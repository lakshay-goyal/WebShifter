<?php
if (!defined('ABSPATH') || ($args['title'] === '' && $args['message'] === '' && empty($args['errors']))) { return; }
?>
<div <?php echo $wrapper_attributes; ?> role="<?php echo $args['status'] === 'error' ? 'alert' : 'status'; ?>" tabindex="-1"><?php if ($args['title'] !== '') : ?><h2><?php echo $text('title'); ?></h2><?php endif; ?><?php if ($args['message'] !== '') : ?><p><?php echo $text('message'); ?></p><?php endif; ?>
<?php if ($args['errors']) : ?><ul><?php foreach (array_slice($args['errors'], 0, 100) as $error) : if (!is_array($error) || empty($error['message'])) continue; ?><li><?php if (!empty($error['fieldId'])) : ?><a href="#<?php echo esc_attr(sanitize_html_class($error['fieldId'])); ?>"><?php echo esc_html($error['message']); ?></a><?php else : echo esc_html($error['message']); endif; ?></li><?php endforeach; ?></ul><?php endif; ?></div>
