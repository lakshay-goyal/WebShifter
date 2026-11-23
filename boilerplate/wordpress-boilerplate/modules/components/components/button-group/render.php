<?php
if (!defined('ABSPATH')) { exit; }
?>
<div <?php echo $wrapper_attributes; ?> role="group" aria-label="<?php echo $attr('label'); ?>">
<?php foreach (array_slice($args['buttons'], 0, 24) as $button) :
    if (!is_array($button)) { continue; }
    $button['size'] = $args['size'];
    if ($args['disabled']) { $button['disabled'] = true; }
    echo $component('button', $button);
endforeach; ?>
</div>
