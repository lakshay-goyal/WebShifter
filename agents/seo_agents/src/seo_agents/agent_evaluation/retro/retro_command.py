"""`seo-agents retro <path> [--out DIR] [--proposal FILE] [--dry-run] [--json]`.

    1. write <seo_dir>/retro/<ts>/packet.json (RetroPacketBuilder; holdout ids scrubbed)
    2. write benchmark candidates for owner-reported misses (tests/fixtures/benchmark/_candidates/)
    3. get a proposal: --proposal FILE (JSON), else the patch-proposer model; when the proposer is unavailable
       (switched off, no key, or it would be the answering model) stop here with exit 0 and say how to continue
    4. PatchGate.try_patch: a seo-retro/<ts> branch, or a learnings/failed_patches.jsonl entry
    5. write <seo_dir>/retro/<ts>/result.json and print the branch, diff stat and the before/after F1 table

--dry-run stops after step 2. Exit codes: 0 ok / nothing to gate, 1 the patch was rejected, 2 invalid input.

    run_retro(args, *, packet_builder=None, proposer=None, gate=None, candidates=None, clock=None) -> exit code
"""

import json
from datetime import datetime, timezone
from pathlib import Path

from seo_agents.agent_evaluation.retro.benchmark_candidates import BenchmarkCandidateWriter
from seo_agents.agent_evaluation.retro.patch_gate import PatchGate
from seo_agents.agent_evaluation.retro.patch_proposer import PatchProposer
from seo_agents.agent_evaluation.retro.retro_packet import RetroPacketBuilder
from seo_agents.shared.errors.exceptions import InvalidInputError
from seo_agents.shared.errors.exit_codes import EXIT_FAILURE, EXIT_OK
from seo_agents.shared.workflow_support.output_layout import OutputLayout, output_root_for


def load_proposal(path):
    try:
        data = json.loads(Path(path).read_text(encoding='utf-8'))
    except OSError as error:
        raise InvalidInputError('cannot read --proposal ' + str(path) + ': ' + str(error)) from error
    except ValueError as error:
        raise InvalidInputError('--proposal ' + str(path) + ' is not JSON: ' + str(error)) from error
    if not isinstance(data, dict):
        raise InvalidInputError('--proposal must hold one JSON object {target_metric, rationale, unified_diff, expected_delta}')
    return data


def f1_rows(before, after):
    checks = sorted(set((before or {}).get('all', {})) | set((after or {}).get('all', {})))
    rows = []
    for check in checks:
        old, new = before.get('all', {}).get(check), (after or {}).get('all', {}).get(check)
        rows.append((check, '-' if old is None else f'{old:.3f}', '-' if new is None else f'{new:.3f}'))
    return rows


def render(result, retro_dir):
    lines = ['retro: ' + ('ACCEPTED' if result['accepted'] else 'REJECTED') + ' (' + result['reason'] + ')']
    if result.get('branch'):
        lines += ['branch: ' + result['branch'] + '  (review and merge or delete it; nothing is merged or pushed)']
    if result.get('diff_stat'):
        lines += ['', result['diff_stat']]
    rows = f1_rows(result.get('before') or {}, result.get('after') or {})
    if rows:
        lines += ['', f"{'check':<28} {'before':>7} {'after':>7}"] + [f'{c:<28} {b:>7} {a:>7}' for c, b, a in rows]
    lines += ['', 'retro folder: ' + str(retro_dir)]
    return '\n'.join(lines)


def run_retro(args, *, packet_builder=None, proposer=None, gate=None, candidates=None, clock=None):
    client_root = Path(args.path).expanduser().resolve()
    if not client_root.is_dir():
        raise InvalidInputError('retro: no such folder: ' + str(client_root))
    layout = OutputLayout(output_root_for(client_root, getattr(args, 'out', None)))
    if not layout.root.is_dir():
        raise InvalidInputError('retro: no context/seo folder at ' + str(layout.root) + ' (run `seo-agents local` first)')
    clock = clock or (lambda: datetime.now(timezone.utc))
    ts = clock().strftime('%Y%m%dT%H%M%SZ')
    retro_dir = layout.retro_dir / ts
    proposal = load_proposal(args.proposal) if getattr(args, 'proposal', None) else None

    packet = (packet_builder or RetroPacketBuilder()).build(layout.root)
    retro_dir.mkdir(parents=True, exist_ok=True)
    (retro_dir / 'packet.json').write_text(json.dumps(packet, indent=2, default=str) + '\n', encoding='utf-8')
    created = [str(path) for path in (candidates or BenchmarkCandidateWriter(clock=clock)).write(layout.root, client_root)]

    def finish(result, code, message):
        result = {'ts': ts, 'packet': str(retro_dir / 'packet.json'), 'candidates': created, **result}
        (retro_dir / 'result.json').write_text(json.dumps(result, indent=2, default=str) + '\n', encoding='utf-8')
        print(json.dumps(result, indent=2, default=str) if getattr(args, 'json', False) else message)
        return code

    if getattr(args, 'dry_run', False):
        return finish({'status': 'dry_run'}, EXIT_OK, 'retro (dry run): packet written to ' + str(retro_dir / 'packet.json')
                      + (f'; {len(created)} benchmark candidate(s) written' if created else ''))
    if proposal is None:
        proposer = proposer or PatchProposer()
        reason = proposer.unavailable_reason()
        if reason:
            return finish({'status': 'needs_proposal', 'reason': reason}, EXIT_OK,
                          'retro: no proposer model (' + reason + ').\nPacket: ' + str(retro_dir / 'packet.json')
                          + '\nWrite a proposal JSON {target_metric, rationale, unified_diff, expected_delta} from it '
                          '(rubric: shared/config/prompts/evals/patch-proposer/SKILL.md) and rerun with --proposal FILE.')
        try:
            proposal = proposer.propose(packet)
        except Exception as error:  # noqa: BLE001 - a failed proposal call ends the retro, it is not a crash
            return finish({'status': 'proposer_failed', 'reason': str(error)[:300]}, EXIT_FAILURE,
                          'retro: the proposer gave no usable patch (' + str(error)[:300] + ')')
    (retro_dir / 'proposal.json').write_text(json.dumps(proposal, indent=2) + '\n', encoding='utf-8')
    outcome = (gate or PatchGate()).try_patch(proposal).to_json_dict()
    return finish({'status': 'accepted' if outcome['accepted'] else 'rejected', **outcome},
                  EXIT_OK if outcome['accepted'] else EXIT_FAILURE, render(outcome, retro_dir))
