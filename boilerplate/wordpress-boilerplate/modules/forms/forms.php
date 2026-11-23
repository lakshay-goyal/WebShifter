<?php
/**
 * Forms block.
 *
 * [agency_form id="contact"] renders an accessible form. JavaScript posts to
 * the agency/v1 REST route; without JavaScript the same handler is reached
 * through admin-post.php. A server-signed token keeps cached pages working
 * without weakening spam controls.
 */

declare(strict_types=1);

namespace Agency\Modules\Forms;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const SUPPORTED_FIELDS = ['name', 'email', 'phone', 'company', 'message', 'consent'];

    private const FIELD_LIMITS = [
        'name' => 120,
        'email' => 254,
        'phone' => 40,
        'company' => 160,
        'message' => 5000,
    ];

    private static ?self $instance = null;

    private static bool $stylesPrinted = false;

    private static bool $scriptQueued = false;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('forms', 'enabled', true)) {
            return;
        }

        add_action('init', [$this, 'init']);
        add_action('rest_api_init', [$this, 'registerRoutes']);
        add_action('admin_post_nopriv_agency_form_submit', [$this, 'handlePost']);
        add_action('admin_post_agency_form_submit', [$this, 'handlePost']);
        add_action('agency_forms_cleanup', [$this, 'cleanup']);
        add_filter('manage_agency_submission_posts_columns', [$this, 'adminColumns']);
        add_action('manage_agency_submission_posts_custom_column', [$this, 'adminColumn'], 10, 2);
    }

    public function init(): void
    {
        $this->registerSubmissionType();
        add_shortcode('agency_form', [$this, 'shortcode']);
        $this->scheduleCleanup();
    }

    public function registerRoutes(): void
    {
        register_rest_route('agency/v1', '/forms/(?P<form>[a-z0-9_-]+)', [
            'methods' => \WP_REST_Server::CREATABLE,
            'callback' => [$this, 'submit'],
            'permission_callback' => [$this, 'authorize'],
            'args' => [
                'form' => [
                    'required' => true,
                    'sanitize_callback' => 'sanitize_key',
                ],
            ],
        ]);
    }

    /**
     * Public route guarded by either a wp_rest nonce or the HMAC token that
     * each rendered form carries. This is a real permission check, not
     * __return_true.
     *
     * @return true|\WP_Error
     */
    public function authorize(\WP_REST_Request $request)
    {
        $form = sanitize_key((string) $request->get_param('form'));
        if ($form === '') {
            return new \WP_Error(
                'agency_forms_bad_form',
                __('Unknown form.', 'agency-forms'),
                ['status' => 400]
            );
        }

        $nonce = $this->paramString($request->get_header('X-WP-Nonce'));
        if ($nonce === '') {
            $nonce = $this->paramString($request->get_param('_wpnonce'));
        }
        if ($nonce !== '' && wp_verify_nonce($nonce, 'wp_rest')) {
            return true;
        }

        $signature = $this->paramString($request->get_param('_agency_sig'));
        if ($signature !== '' && $this->validToken($form, $signature)) {
            return true;
        }

        return new \WP_Error(
            'agency_forms_expired',
            __('This form session has expired. Reload the page and try again.', 'agency-forms'),
            ['status' => 403]
        );
    }

    public function submit(\WP_REST_Request $request): \WP_REST_Response
    {
        $form = sanitize_key((string) $request->get_param('form'));
        $input = [
            'name' => $request->get_param('name'),
            'email' => $request->get_param('email'),
            'phone' => $request->get_param('phone'),
            'company' => $request->get_param('company'),
            'message' => $request->get_param('message'),
            'consent' => $request->get_param('consent'),
            'agency_hp' => $request->get_param('agency_hp'),
        ];

        $result = $this->process($form, $input);

        return agency_json(
            [
                'ok' => $result['ok'],
                'message' => $result['message'],
                'errors' => $result['errors'],
            ],
            $result['status']
        );
    }

    public function handlePost(): void
    {
        $form = isset($_POST['form_id']) ? sanitize_key(wp_unslash((string) $_POST['form_id'])) : '';
        $nonce = isset($_POST['_wpnonce']) ? sanitize_text_field(wp_unslash((string) $_POST['_wpnonce'])) : '';
        $signature = isset($_POST['_agency_sig']) ? sanitize_text_field(wp_unslash((string) $_POST['_agency_sig'])) : '';

        $authorized = ($nonce !== '' && wp_verify_nonce($nonce, 'wp_rest'))
            || ($signature !== '' && $this->validToken($form, $signature));

        if ($form === '' || !$authorized) {
            $this->redirectBack($form !== '' ? $form : 'contact', 'expired');
        }

        $input = [
            'name' => isset($_POST['name']) && is_scalar($_POST['name']) ? wp_unslash((string) $_POST['name']) : '',
            'email' => isset($_POST['email']) && is_scalar($_POST['email']) ? wp_unslash((string) $_POST['email']) : '',
            'phone' => isset($_POST['phone']) && is_scalar($_POST['phone']) ? wp_unslash((string) $_POST['phone']) : '',
            'company' => isset($_POST['company']) && is_scalar($_POST['company']) ? wp_unslash((string) $_POST['company']) : '',
            'message' => isset($_POST['message']) && is_scalar($_POST['message']) ? wp_unslash((string) $_POST['message']) : '',
            'consent' => !empty($_POST['consent']),
            'agency_hp' => isset($_POST['agency_hp']) && is_scalar($_POST['agency_hp']) ? wp_unslash((string) $_POST['agency_hp']) : '',
        ];

        $result = $this->process($form, $input);

        if ($result['ok']) {
            $this->redirectBack($form, 'success');
        }

        $status = $result['status'] === 429 ? 'rate' : ($result['code'] === 'validation' ? 'validation' : 'error');
        $this->redirectBack($form, $status);
    }

    /**
     * @param array<string, mixed> $input
     * @return array{ok:bool, status:int, code:string, message:string, errors:array<string, string>}
     */
    private function process(string $form, array $input): array
    {
        $form = sanitize_key($form);
        if ($form === '' || strlen($form) > 64) {
            return $this->failure('bad_form', 400, __('Unknown form.', 'agency-forms'));
        }

        $successMessage = (string) agency_config('forms', 'success_message', 'Thanks — we will be in touch.');

        if (
            (bool) agency_config('forms', 'honeypot', true)
            && trim($this->scalar($input, 'agency_hp')) !== ''
        ) {
            agency_log('forms', 'Honeypot triggered.', ['form' => $form]);

            // Deliberately indistinguishable from success.
            return [
                'ok' => true,
                'status' => 200,
                'code' => 'ok',
                'message' => $successMessage,
                'errors' => [],
            ];
        }

        $limit = max(1, (int) agency_config('forms', 'rate_limit', 5));
        $window = max(60, (int) agency_config('forms', 'rate_window', 600));
        if (!agency_rate_limit('forms_' . $form, $limit, $window)) {
            return $this->failure(
                'rate_limited',
                429,
                __('Too many submissions from this connection. Please try again later.', 'agency-forms')
            );
        }

        $allowed = $this->allowedFields();
        $data = [];
        $errors = [];

        foreach (['name', 'email', 'phone', 'company', 'message'] as $field) {
            if (!in_array($field, $allowed, true)) {
                continue;
            }

            $value = $this->scalar($input, $field);
            $value = $field === 'email'
                ? sanitize_email($value)
                : ($field === 'message' ? sanitize_textarea_field($value) : sanitize_text_field($value));

            $limitLength = self::FIELD_LIMITS[$field] ?? 5000;
            $valueLength = function_exists('mb_strlen') ? mb_strlen($value) : strlen($value);
            if ($value !== '' && $valueLength > $limitLength) {
                $errors[$field] = __('This field is too long.', 'agency-forms');
                continue;
            }

            if ($field === 'name' && trim($value) === '') {
                $errors['name'] = __('Please enter your name.', 'agency-forms');
            }
            if ($field === 'email' && !is_email($value)) {
                $errors['email'] = __('Please enter a valid email address.', 'agency-forms');
            }
            if ($field === 'message' && trim($value) === '') {
                $errors['message'] = __('Please enter a message.', 'agency-forms');
            }

            $data[$field] = $value;
        }

        if (in_array('message', $allowed, true)) {
            $minLength = max(0, (int) agency_config('forms', 'min_message_length', 10));
            $messageLength = isset($data['message'])
                ? (function_exists('mb_strlen') ? mb_strlen((string) $data['message']) : strlen((string) $data['message']))
                : 0;
            if ($minLength > 0 && $messageLength > 0 && $messageLength < $minLength) {
                $errors['message'] = sprintf(
                    /* translators: %d: minimum number of characters. */
                    __('Please write at least %d characters.', 'agency-forms'),
                    $minLength
                );
            }
        }

        $consentRequired = in_array('consent', $allowed, true);
        $consent = !empty($input['consent']);
        if ($consentRequired && !$consent) {
            $errors['consent'] = __('Please confirm that you agree to be contacted.', 'agency-forms');
        }
        if ($consentRequired) {
            $data['consent'] = $consent;
        }

        if ($errors !== []) {
            return [
                'ok' => false,
                'status' => 422,
                'code' => 'validation',
                'message' => __('Please check the form and try again.', 'agency-forms'),
                'errors' => $errors,
            ];
        }

        $submissionId = 0;
        if ((bool) agency_config('forms', 'store_submissions', true)) {
            $submissionId = $this->store($form, $data);
        }

        /**
         * Fires after validation and storage, before email delivery. Keep
         * listeners fast; use a queue for remote CRM calls.
         *
         * @param string               $form Form slug.
         * @param array<string, mixed> $data Sanitised field values.
         */
        do_action('agency_form_submitted', $form, $data);
        do_action('agency_form_submitted_' . $form, $data);

        $this->sendNotification($form, $data);

        return [
            'ok' => true,
            'status' => 200,
            'code' => 'ok',
            'message' => $successMessage,
            'errors' => [],
        ];
    }

    /**
     * @param array<string, mixed> $data
     */
    private function store(string $form, array $data): int
    {
        $name = isset($data['name']) && $data['name'] !== ''
            ? (string) $data['name']
            : (isset($data['email']) ? (string) $data['email'] : __('Submission', 'agency-forms'));

        $meta = ['_agency_form_id' => $form];
        foreach ($data as $field => $value) {
            $meta['_agency_field_' . sanitize_key((string) $field)] = $field === 'consent'
                ? ($value ? '1' : '0')
                : (string) $value;
        }

        $postId = wp_insert_post(
            [
                'post_type' => 'agency_submission',
                'post_status' => 'publish',
                'post_title' => sanitize_text_field(sprintf('%s: %s', $form, $name)),
                'post_content' => isset($data['message']) ? (string) $data['message'] : '',
                'meta_input' => $meta,
            ],
            true
        );

        if (is_wp_error($postId)) {
            agency_log('forms', 'Could not store submission.', [
                'form' => $form,
                'error' => $postId->get_error_code(),
            ]);

            return 0;
        }

        return (int) $postId;
    }

    /**
     * @param array<string, mixed> $data
     */
    private function sendNotification(string $form, array $data): void
    {
        $recipients = $this->recipients();
        if ($recipients === []) {
            agency_log('forms', 'No valid recipients configured.', ['form' => $form]);

            return;
        }

        $labels = [
            'name' => __('Name', 'agency-forms'),
            'email' => __('Email', 'agency-forms'),
            'phone' => __('Phone', 'agency-forms'),
            'company' => __('Company', 'agency-forms'),
            'message' => __('Message', 'agency-forms'),
            'consent' => __('Consent', 'agency-forms'),
        ];

        $lines = [
            sprintf(__('New submission from the %s form.', 'agency-forms'), $form),
            '',
        ];

        foreach ($data as $field => $value) {
            if ($field === 'consent') {
                $lines[] = $labels['consent'] . ': ' . ($value ? __('Yes', 'agency-forms') : __('No', 'agency-forms'));
                continue;
            }
            if ($value === '') {
                continue;
            }
            $lines[] = ($labels[$field] ?? ucfirst((string) $field)) . ': ' . (string) $value;
        }

        $prefix = trim(sanitize_text_field((string) agency_config('forms', 'subject_prefix', '[Website]')));
        $subject = trim($prefix . ' ' . sprintf(__('New %s enquiry', 'agency-forms'), $form));
        $headers = ['Content-Type: text/plain; charset=UTF-8'];

        $from = sanitize_email((string) agency_config('forms', 'from_email', ''));
        if (is_email($from)) {
            $headers[] = 'From: ' . $from;
        }
        if (isset($data['email']) && is_email((string) $data['email'])) {
            $headers[] = 'Reply-To: ' . (string) $data['email'];
        }

        $sent = wp_mail($recipients, $subject, implode("\n", $lines), $headers);
        if (!$sent) {
            agency_log('forms', 'Notification email failed.', [
                'form' => $form,
                'recipients' => count($recipients),
            ]);
        }
    }

    /**
     * @return array<int, string>
     */
    private function recipients(): array
    {
        $configured = (array) agency_config('forms', 'recipients', []);
        $recipients = [];

        foreach ($configured as $candidate) {
            if (!is_scalar($candidate)) {
                continue;
            }
            $email = sanitize_email((string) $candidate);
            if (is_email($email)) {
                $recipients[] = $email;
            }
        }

        if ($recipients === []) {
            $admin = sanitize_email((string) get_option('admin_email'));
            if (is_email($admin)) {
                $recipients[] = $admin;
            }
        }

        return array_values(array_unique($recipients));
    }

    /**
     * @return array<int, string>
     */
    private function allowedFields(): array
    {
        $configured = (array) agency_config('forms', 'allowed_fields', self::SUPPORTED_FIELDS);
        $allowed = [];

        foreach ($configured as $field) {
            if (!is_scalar($field)) {
                continue;
            }
            $field = sanitize_key((string) $field);
            if (in_array($field, self::SUPPORTED_FIELDS, true) && !in_array($field, $allowed, true)) {
                $allowed[] = $field;
            }
        }

        return $allowed === [] ? self::SUPPORTED_FIELDS : $allowed;
    }

    /**
     * @param array<string, mixed> $atts
     */
    public function shortcode(array $atts = []): string
    {
        $atts = shortcode_atts(['id' => 'contact'], $atts, 'agency_form');
        $form = sanitize_key((string) $atts['id']);
        if ($form === '') {
            $form = 'contact';
        }

        $allowed = $this->allowedFields();
        $honeypot = (bool) agency_config('forms', 'honeypot', true);
        $endpoint = rest_url('agency/v1/forms/' . $form);
        $token = $this->token($form);
        $nonce = wp_create_nonce('wp_rest');
        $minMessage = max(0, (int) agency_config('forms', 'min_message_length', 10));

        if (!self::$scriptQueued) {
            add_action('wp_footer', [$this, 'printScript'], 30);
            self::$scriptQueued = true;
        }

        $html = '';
        if (!self::$stylesPrinted) {
            $html .= $this->styles();
            self::$stylesPrinted = true;
        }

        $html .= $this->notice($form);
        $html .= sprintf(
            '<form class="agency-form" id="agency-form-%s" method="post" action="%s" data-agency-form="%s" data-endpoint="%s">',
            esc_attr($form),
            esc_url(admin_url('admin-post.php')),
            esc_attr($form),
            esc_url($endpoint)
        );

        $html .= '<input type="hidden" name="action" value="agency_form_submit" />';
        $html .= sprintf('<input type="hidden" name="form_id" value="%s" />', esc_attr($form));
        $html .= sprintf('<input type="hidden" name="_agency_sig" value="%s" />', esc_attr($token));
        $html .= sprintf('<input type="hidden" name="_wpnonce" value="%s" />', esc_attr($nonce));

        if ($honeypot) {
            $html .= '<div class="agency-form__hp" aria-hidden="true">';
            $html .= '<label for="agency-hp-' . esc_attr($form) . '">Website</label>';
            $html .= sprintf(
                '<input type="text" id="agency-hp-%s" name="agency_hp" value="" tabindex="-1" autocomplete="off" />',
                esc_attr($form)
            );
            $html .= '</div>';
        }

        if (in_array('name', $allowed, true)) {
            $html .= $this->fieldText($form, 'name', __('Name', 'agency-forms'), 'text', true, 'name');
        }
        if (in_array('email', $allowed, true)) {
            $html .= $this->fieldText($form, 'email', __('Email', 'agency-forms'), 'email', true, 'email');
        }
        if (in_array('phone', $allowed, true)) {
            $html .= $this->fieldText($form, 'phone', __('Phone', 'agency-forms'), 'tel', false, 'tel');
        }
        if (in_array('company', $allowed, true)) {
            $html .= $this->fieldText($form, 'company', __('Company', 'agency-forms'), 'text', false, 'organization');
        }
        if (in_array('message', $allowed, true)) {
            $html .= sprintf(
                '<p class="agency-form__field"><label for="agency-%s-message">%s</label><textarea id="agency-%s-message" name="message" rows="6" maxlength="5000"%s required></textarea></p>',
                esc_attr($form),
                esc_html__('Message', 'agency-forms'),
                esc_attr($form),
                $minMessage > 0 ? ' minlength="' . esc_attr((string) $minMessage) . '"' : ''
            );
        }
        if (in_array('consent', $allowed, true)) {
            $html .= sprintf(
                '<p class="agency-form__field agency-form__consent"><label for="agency-%s-consent"><input type="checkbox" id="agency-%s-consent" name="consent" value="1" required /> %s</label></p>',
                esc_attr($form),
                esc_attr($form),
                esc_html__('I agree to be contacted about this enquiry.', 'agency-forms')
            );
        }

        $html .= sprintf(
            '<p class="agency-form__actions"><button type="submit" class="agency-form__submit">%s</button></p>',
            esc_html__('Send message', 'agency-forms')
        );
        $html .= '<p class="agency-form__status" role="status" aria-live="polite" data-agency-status></p>';
        $html .= '</form>';

        return $html;
    }

    private function fieldText(string $form, string $name, string $label, string $type, bool $required, string $autocomplete): string
    {
        return sprintf(
            '<p class="agency-form__field"><label for="agency-%s-%s">%s</label><input type="%s" id="agency-%s-%s" name="%s" autocomplete="%s"%s /></p>',
            esc_attr($form),
            esc_attr($name),
            esc_html($label),
            esc_attr($type),
            esc_attr($form),
            esc_attr($name),
            esc_attr($name),
            esc_attr($autocomplete),
            $required ? ' required' : ''
        );
    }

    private function notice(string $form): string
    {
        if (!isset($_GET['agency_form'], $_GET['agency_status'])) {
            return '';
        }
        if (!is_scalar($_GET['agency_form']) || !is_scalar($_GET['agency_status'])) {
            return '';
        }

        $requestedForm = sanitize_key(wp_unslash((string) $_GET['agency_form']));
        $status = sanitize_key(wp_unslash((string) $_GET['agency_status']));
        if ($requestedForm !== $form) {
            return '';
        }

        $messages = [
            'success' => (string) agency_config('forms', 'success_message', 'Thanks — we will be in touch.'),
            'validation' => __('Please check the form and try again.', 'agency-forms'),
            'rate' => __('Too many submissions from this connection. Please try again later.', 'agency-forms'),
            'expired' => __('This form session has expired. Reload the page and try again.', 'agency-forms'),
            'error' => __('Sorry, the form could not be sent. Please try again.', 'agency-forms'),
        ];

        if (!isset($messages[$status])) {
            return '';
        }

        $class = $status === 'success' ? 'success' : 'error';

        return sprintf(
            '<div class="agency-form__notice agency-form__notice--%s" role="status">%s</div>',
            esc_attr($class),
            esc_html($messages[$status])
        );
    }

    public function printScript(): void
    {
        if (self::$scriptQueued === false) {
            return;
        }
        self::$scriptQueued = false;

        $script = <<<'JS'
(function () {
  function showStatus(form, message, ok) {
    var status = form.querySelector('[data-agency-status]');
    if (!status) { return; }
    status.textContent = message;
    status.className = 'agency-form__status ' + (ok ? 'agency-form__status--success' : 'agency-form__status--error');
  }

  function handle(form) {
    form.addEventListener('submit', function (event) {
      if (!window.fetch || !window.FormData) { return; }
      event.preventDefault();

      var endpoint = form.getAttribute('data-endpoint');
      var submit = form.querySelector('[type="submit"]');
      var nonce = form.querySelector('input[name="_wpnonce"]');
      if (!endpoint) { return; }

      if (submit) { submit.disabled = true; }
      showStatus(form, 'Sending…', true);

      var headers = { Accept: 'application/json' };
      if (nonce && nonce.value) { headers['X-WP-Nonce'] = nonce.value; }

      fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: headers,
        body: new FormData(form)
      }).then(function (response) {
        return response.text().then(function (text) {
          var body = {};
          try { body = JSON.parse(text); } catch (error) { body = {}; }
          return { ok: response.ok, body: body };
        });
      }).then(function (result) {
        if (result.ok && result.body && result.body.ok) {
          form.reset();
          showStatus(form, result.body.message || 'Thanks — we will be in touch.', true);
          if (submit) { submit.disabled = true; }
          return;
        }
        var message = (result.body && result.body.message) ? result.body.message : 'Sorry, the form could not be sent. Please try again.';
        var errors = (result.body && result.body.errors) ? result.body.errors : ((result.body && result.body.data && result.body.data.errors) ? result.body.data.errors : null);
        if (errors) {
          var first = Object.keys(errors)[0];
          if (first) { message = errors[first]; }
        }
        showStatus(form, message, false);
        if (submit) { submit.disabled = false; }
      }).catch(function () {
        showStatus(form, 'Sorry, the form could not be sent. Please try again.', false);
        if (submit) { submit.disabled = false; }
      });
    });
  }

  var forms = document.querySelectorAll('form[data-agency-form]');
  Array.prototype.forEach.call(forms, handle);
})();
JS;

        echo '<script>' . "\n" . $script . "\n" . '</script>' . "\n";
    }

    private function styles(): string
    {
        return <<<'CSS'
<style id="agency-forms-css">
.agency-form{max-width:640px}
.agency-form__field{margin:0 0 14px}
.agency-form__field label{display:block;margin-bottom:5px;font-weight:600}
.agency-form__field input[type="text"],.agency-form__field input[type="email"],.agency-form__field input[type="tel"],.agency-form__field textarea{box-sizing:border-box;width:100%;padding:10px 12px;border:1px solid #767676;border-radius:6px;font:inherit;background:#fff;color:#1c1c1c}
.agency-form__field input:focus,.agency-form__field textarea:focus{outline:3px solid #2f6fed;outline-offset:1px}
.agency-form__field input:user-invalid,.agency-form__field textarea:user-invalid{border-color:#b32d2e}
.agency-form__consent label{display:flex;align-items:flex-start;gap:8px;font-weight:400}
.agency-form__consent input{margin-top:4px}
.agency-form__actions{margin:0}
.agency-form__submit{appearance:none;border:1px solid #1c1c1c;border-radius:8px;background:#1c1c1c;color:#fff;padding:11px 18px;font:inherit;cursor:pointer}
.agency-form__submit:disabled{opacity:.6;cursor:progress}
.agency-form__status{min-height:1.4em;margin:12px 0 0}
.agency-form__status--success{color:#146c2e}
.agency-form__status--error{color:#b32d2e}
.agency-form__notice{padding:10px 12px;border-radius:6px;margin:0 0 14px;border:1px solid currentColor}
.agency-form__notice--success{color:#146c2e}
.agency-form__notice--error{color:#b32d2e}
.agency-form__hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden}
</style>
CSS;
    }

    private function token(string $form): string
    {
        $issued = time();
        $signature = hash_hmac('sha256', $form . '|' . $issued, wp_salt('nonce'));

        return $issued . '.' . $signature;
    }

    private function validToken(string $form, string $token): bool
    {
        if ($form === '' || $token === '') {
            return false;
        }

        $parts = explode('.', $token, 2);
        if (count($parts) !== 2) {
            return false;
        }

        $issued = (int) $parts[0];
        $ttl = (int) apply_filters('agency_forms_token_ttl', 2 * DAY_IN_SECONDS);
        if ($issued <= 0 || $issued > time() + 300 || (time() - $issued) > max(300, $ttl)) {
            return false;
        }

        $expected = hash_hmac('sha256', $form . '|' . $issued, wp_salt('nonce'));

        return hash_equals($expected, $parts[1]);
    }

    private function scheduleCleanup(): void
    {
        $hook = 'agency_forms_cleanup';

        if (!(bool) agency_config('forms', 'store_submissions', true)) {
            $timestamp = wp_next_scheduled($hook);
            if ($timestamp !== false) {
                wp_unschedule_event($timestamp, $hook);
            }

            return;
        }

        if (wp_next_scheduled($hook) === false) {
            wp_schedule_event(time() + HOUR_IN_SECONDS, 'daily', $hook);
        }
    }

    public function cleanup(): void
    {
        $days = max(1, (int) agency_config('forms', 'retention_days', 90));
        $cutoff = gmdate('Y-m-d H:i:s', time() - ($days * DAY_IN_SECONDS));

        $ids = get_posts([
            'post_type' => 'agency_submission',
            'post_status' => 'any',
            'posts_per_page' => 500,
            'fields' => 'ids',
            'no_found_rows' => true,
            'ignore_sticky_posts' => true,
            'suppress_filters' => true,
            'date_query' => [
                [
                    'column' => 'post_date_gmt',
                    'before' => $cutoff,
                    'inclusive' => true,
                ],
            ],
        ]);

        foreach ($ids as $id) {
            wp_delete_post((int) $id, true);
        }
    }

    public function adminColumns(array $columns): array
    {
        return [
            'cb' => $columns['cb'] ?? '<input type="checkbox" />',
            'title' => __('Submission', 'agency-forms'),
            'agency_form' => __('Form', 'agency-forms'),
            'agency_email' => __('Email', 'agency-forms'),
            'agency_message' => __('Message', 'agency-forms'),
            'date' => __('Date', 'agency-forms'),
        ];
    }

    public function adminColumn(string $column, int $postId): void
    {
        if ($column === 'agency_form') {
            echo esc_html((string) get_post_meta($postId, '_agency_form_id', true));
            return;
        }

        if ($column === 'agency_email') {
            echo esc_html((string) get_post_meta($postId, '_agency_field_email', true));
            return;
        }

        if ($column === 'agency_message') {
            $message = (string) get_post_meta($postId, '_agency_field_message', true);
            echo esc_html(wp_trim_words($message, 14, '…'));
        }
    }

    private function registerSubmissionType(): void
    {
        register_post_type('agency_submission', [
            'labels' => [
                'name' => __('Form submissions', 'agency-forms'),
                'singular_name' => __('Form submission', 'agency-forms'),
                'menu_name' => __('Submissions', 'agency-forms'),
                'all_items' => __('Form submissions', 'agency-forms'),
                'view_item' => __('View submission', 'agency-forms'),
                'search_items' => __('Search submissions', 'agency-forms'),
                'not_found' => __('No submissions found.', 'agency-forms'),
            ],
            'public' => false,
            'publicly_queryable' => false,
            'show_ui' => true,
            'show_in_menu' => true,
            'show_in_rest' => false,
            'menu_position' => 27,
            'menu_icon' => 'dashicons-email-alt',
            'supports' => ['title'],
            'has_archive' => false,
            'rewrite' => false,
            'query_var' => false,
            'can_export' => false,
            'delete_with_user' => false,
            'capability_type' => 'post',
            'map_meta_cap' => true,
            'capabilities' => [
                'create_posts' => 'manage_options',
                'edit_posts' => 'manage_options',
                'edit_others_posts' => 'manage_options',
                'edit_private_posts' => 'manage_options',
                'edit_published_posts' => 'manage_options',
                'publish_posts' => 'manage_options',
                'read_private_posts' => 'manage_options',
                'delete_posts' => 'manage_options',
                'delete_others_posts' => 'manage_options',
                'delete_private_posts' => 'manage_options',
                'delete_published_posts' => 'manage_options',
            ],
        ]);
    }

    private function redirectBack(string $form, string $status): void
    {
        $referer = wp_get_referer();
        if (!is_string($referer) || $referer === '') {
            $referer = home_url('/');
        }

        $url = add_query_arg(
            [
                'agency_form' => sanitize_key($form) !== '' ? sanitize_key($form) : 'contact',
                'agency_status' => $status,
            ],
            $referer
        );

        wp_safe_redirect($url);
        exit;
    }

    private function scalar(array $input, string $key): string
    {
        if (!isset($input[$key]) || !is_scalar($input[$key])) {
            return '';
        }

        return (string) $input[$key];
    }

    private function paramString(mixed $value): string
    {
        return is_scalar($value) ? trim((string) $value) : '';
    }

    /**
     * @return array{ok:false, status:int, code:string, message:string, errors:array<string, string>}
     */
    private function failure(string $code, int $status, string $message): array
    {
        return [
            'ok' => false,
            'status' => $status,
            'code' => $code,
            'message' => $message,
            'errors' => [],
        ];
    }
}

Plugin::instance()->boot();
