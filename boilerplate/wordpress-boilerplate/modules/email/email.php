<?php
/**
 * Email Delivery block.
 *
 * Configures PHPMailer, applies site-wide sender filters, optionally suppresses
 * all mail and records a capped recipients/subject log. Message bodies are
 * never written to the log.
 */

declare(strict_types=1);

namespace Agency\Modules\Email;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const LOG_OPTION = 'agency_email_log';

    private const LOG_LIMIT = 200;

    private static ?self $instance = null;

    /** @var array<int, array{to: array<int, string>, subject: string}> */
    private static array $pending = [];

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_setting('email', 'enabled', true)) {
            return;
        }

        add_action('phpmailer_init', [$this, 'configureMailer']);
        add_filter('wp_mail_from', [$this, 'fromEmail']);
        add_filter('wp_mail_from_name', [$this, 'fromName']);
        add_action('admin_notices', [$this, 'adminNotice']);

        if ((bool) agency_setting('email', 'disable_emails', false)) {
            add_filter('pre_wp_mail', [$this, 'suppressMail'], 10, 2);
        }

        if ((bool) agency_setting('email', 'log_emails', true)) {
            add_filter('wp_mail', [$this, 'rememberMail'], 10, 1);
            add_action('wp_mail_succeeded', [$this, 'logSuccess'], 10, 1);
            add_action('wp_mail_failed', [$this, 'logFailure'], 10, 1);
        }
    }

    /**
     * @param mixed $phpmailer PHPMailer instance provided by wp_mail().
     */
    public function configureMailer($phpmailer): void
    {
        if (!is_object($phpmailer) || !method_exists($phpmailer, 'isSMTP')) {
            return;
        }

        if ((bool) agency_setting('email', 'smtp_enabled', false)) {
            $host = trim(sanitize_text_field((string) agency_setting('email', 'host', 'mailpit')));
            $port = max(1, min(65535, (int) agency_setting('email', 'port', 1025)));
            $encryption = (string) agency_setting('email', 'encryption', 'none');
            if (!in_array($encryption, ['none', 'tls', 'ssl'], true)) {
                $encryption = 'none';
            }

            $username = trim(sanitize_text_field((string) agency_setting('email', 'username', '')));
            $password = (string) agency_setting('email', 'password', '');

            $phpmailer->isSMTP();
            $phpmailer->Host = $host;
            $phpmailer->Port = $port;
            $phpmailer->Timeout = 10;

            if ($encryption === 'none') {
                $phpmailer->SMTPSecure = '';
                // Local relays such as Mailpit do not advertise STARTTLS.
                $phpmailer->SMTPAutoTLS = false;
            } else {
                $phpmailer->SMTPSecure = $encryption;
                $phpmailer->SMTPAutoTLS = true;
            }

            if ($username !== '') {
                $phpmailer->SMTPAuth = true;
                $phpmailer->Username = $username;
                $phpmailer->Password = $password;
            } else {
                $phpmailer->SMTPAuth = false;
            }
        }

        if ((bool) agency_setting('email', 'return_path', true)) {
            $from = sanitize_email((string) ($phpmailer->From ?? ''));
            if (!is_email($from)) {
                $from = sanitize_email((string) agency_setting('email', 'from_email', ''));
            }
            if (is_email($from)) {
                $phpmailer->Sender = $from;
            }
        }
    }

    public function fromEmail(string $email): string
    {
        $configured = sanitize_email((string) agency_setting('email', 'from_email', ''));

        return is_email($configured) ? $configured : $email;
    }

    public function fromName(string $name): string
    {
        $configured = trim(sanitize_text_field((string) agency_setting('email', 'from_name', '')));

        return $configured === '' ? $name : $configured;
    }

    /**
     * @param mixed                $pre  Short-circuit value from an earlier filter.
     * @param array<string, mixed> $atts wp_mail() arguments.
     */
    public function suppressMail($pre, array $atts)
    {
        if ($pre !== null) {
            return $pre;
        }

        agency_log('email', 'Outgoing email suppressed by disable_emails.', [
            'to' => $this->recipientList($atts['to'] ?? ''),
            'subject' => sanitize_text_field((string) ($atts['subject'] ?? '')),
        ]);

        return true;
    }

    /**
     * @param array<string, mixed> $atts
     * @return array<string, mixed>
     */
    public function rememberMail(array $atts): array
    {
        self::$pending[] = [
            'to' => $this->recipientList($atts['to'] ?? ''),
            'subject' => $this->shortSubject((string) ($atts['subject'] ?? '')),
        ];

        if (count(self::$pending) > 50) {
            array_shift(self::$pending);
        }

        return $atts;
    }

    /**
     * @param mixed $mailer PHPMailer instance passed by WordPress.
     */
    public function logSuccess($mailer): void
    {
        $this->record(true);
    }

    public function logFailure(\WP_Error $error): void
    {
        agency_log('email', 'Email delivery failed.', ['code' => $error->get_error_code()]);
        $this->record(false);
    }

    public function adminNotice(): void
    {
        if (!current_user_can('manage_options')) {
            return;
        }

        $problems = $this->configurationProblems();
        if ($problems === []) {
            return;
        }

        echo '<div class="notice notice-warning"><p><strong>' . esc_html__('Agency Email', 'agency-email') . '</strong></p><ul>';
        foreach ($problems as $problem) {
            echo '<li>' . esc_html($problem) . '</li>';
        }
        echo '</ul></div>';
    }

    /**
     * @return array<int, string>
     */
    private function configurationProblems(): array
    {
        $problems = [];

        if ((bool) agency_setting('email', 'disable_emails', false)) {
            $problems[] = __('All outgoing email is currently disabled.', 'agency-email');
        }

        if ((bool) agency_setting('email', 'smtp_enabled', false)) {
            $host = trim((string) agency_setting('email', 'host', ''));
            if ($host === '') {
                $problems[] = __('SMTP is enabled but no host is configured.', 'agency-email');
            }

            $port = (int) agency_setting('email', 'port', 0);
            if ($port < 1 || $port > 65535) {
                $problems[] = __('SMTP port is outside the valid range.', 'agency-email');
            }

            $username = trim((string) agency_setting('email', 'username', ''));
            $password = (string) agency_setting('email', 'password', '');
            if ($username !== '' && $password === '') {
                $problems[] = __('SMTP authentication is configured but AGENCY_EMAIL_PASSWORD is empty.', 'agency-email');
            }
        }

        $from = trim((string) agency_setting('email', 'from_email', ''));
        if ($from !== '' && !is_email($from)) {
            $problems[] = __('The configured From address is not a valid email address.', 'agency-email');
        }

        return $problems;
    }

    private function record(bool $ok): void
    {
        $mail = array_pop(self::$pending);
        if (!is_array($mail)) {
            return;
        }

        $log = get_option(self::LOG_OPTION, []);
        if (!is_array($log)) {
            $log = [];
        }

        $log[] = [
            'time' => gmdate('c'),
            'to' => array_slice($mail['to'], 0, 10),
            'subject' => $this->shortSubject($mail['subject']),
            'ok' => $ok,
        ];

        if (count($log) > self::LOG_LIMIT) {
            $log = array_slice($log, -self::LOG_LIMIT);
        }

        update_option(self::LOG_OPTION, $log, false);
    }

    /**
     * @return array<int, string>
     */
    private function recipientList(mixed $to): array
    {
        $candidates = is_array($to) ? $to : preg_split('/\s*,\s*/', (string) $to);
        if (!is_array($candidates)) {
            $candidates = [];
        }

        $recipients = [];
        foreach ($candidates as $candidate) {
            if (!is_scalar($candidate)) {
                continue;
            }
            $email = sanitize_email((string) $candidate);
            if (is_email($email)) {
                $recipients[] = $email;
            }
        }

        return array_values(array_unique($recipients));
    }

    private function shortSubject(string $subject): string
    {
        $subject = sanitize_text_field($subject);

        return function_exists('mb_substr') ? mb_substr($subject, 0, 180) : substr($subject, 0, 180);
    }
}

Plugin::instance()->boot();
