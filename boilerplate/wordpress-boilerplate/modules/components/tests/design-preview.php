<?php
/** Local development acceptance: PHP/Gutenberg persistence, Hero API and async states. Outputs browser fixture HTML. */
if (!defined('ABSPATH') || wp_get_environment_type() !== 'development') { throw new RuntimeException('Development WordPress only.'); }
use Agency\Modules\Components\Registry;
use Agency\Modules\Components\Settings;
$check = static function (bool $ok, string $message): void { if (!$ok) { throw new RuntimeException($message); } };
$postId = 0;
try {
    $attrs = ['title' => 'Persisted design fixture', 'titleAs' => 'h3', 'variant' => 'centered', 'variables' => ['--agency-ui-hero-title-size' => '41px']];
    $serialize = static fn(array $value): string => serialize_block(['blockName' => 'agency-ui/hero', 'attrs' => $value, 'innerBlocks' => [], 'innerContent' => []]);
    $postId = wp_insert_post(['post_type' => 'page', 'post_status' => 'draft', 'post_title' => 'Agency ephemeral component acceptance', 'post_content' => wp_slash($serialize($attrs))], true);
    $check(!is_wp_error($postId) && $postId > 0, 'Cannot create isolated draft fixture');
    $saved = get_post($postId)->post_content;
    $check(parse_blocks($saved)[0]['attrs']['variables']['--agency-ui-hero-title-size'] === '41px', 'Gutenberg variables lost on readback');
    $check(str_contains(do_blocks($saved), '<h3 class="agency-ui-hero__title">Persisted design fixture</h3>'), 'Gutenberg title level or content lost');
    $attrs['variables']['--agency-ui-hero-title-size'] = '39px';
    wp_update_post(['ID' => $postId, 'post_content' => wp_slash($serialize($attrs))]);
    $check(str_contains(do_blocks(get_post($postId)->post_content), '--agency-ui-hero-title-size:39px'), 'Updated style did not propagate');
} finally {
    if (is_int($postId) && $postId > 0) { wp_delete_post($postId, true); }
}
$loading = agency_component('product-grid', ['loading' => true, 'loadingCount' => 99, 'errorMessage' => 'Must be hidden']);
$check(substr_count($loading, 'class="agency-ui agency-ui-skeleton"') === 12, 'Skeleton count not bounded or not rendered');
$check(str_contains($loading, 'aria-busy="true"') && !str_contains($loading, 'Must be hidden'), 'Loading must suppress errors/products');
$error = agency_component('product-grid', ['products' => [], 'errorMessage' => 'Request failed']);
$check(str_contains($error, 'Request failed') && !str_contains($error, 'agency-ui-empty-state'), 'Error was presented as zero results');
$empty = agency_component('product-grid', ['products' => []]);
$check(str_contains($empty, 'agency-ui-empty-state'), 'Confirmed empty results missing');
$base = dirname(__DIR__);
$css = file_get_contents($base . '/assets/base.css') . Settings::css();
foreach (glob($base . '/components/*/style.css') as $path) { $css .= file_get_contents($path); }
$attachments = get_posts(['post_type' => 'attachment', 'post_mime_type' => 'image', 'posts_per_page' => 1]);
$image = $attachments ? wp_get_attachment_image_url($attachments[0]->ID, 'large') : '';
?>
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WordPress design acceptance</title><style>
<?php echo $css; ?>
body{margin:0;font-family:system-ui;background:#f7f7f5}.scope{margin:1rem;padding:1rem;background:white}.case{margin-block:1rem;min-width:0}.controls{padding:1rem;display:flex;gap:1rem;flex-wrap:wrap} .controls label{display:grid;gap:.25rem}
.scope[data-client="editorial"]{--agency-ui-hero-title-size:42px;--agency-ui-hero-title-font:Georgia,serif;--agency-ui-hero-title-weight:400;--agency-ui-hero-gap:48px;--agency-ui-color-action:#283b30}
.scope[data-client="expressive"]{--agency-ui-hero-title-size:36px;--agency-ui-hero-title-font:system-ui;--agency-ui-hero-title-weight:700;--agency-ui-hero-gap:24px;--agency-ui-color-action:#6b2780}
</style></head><body><h1>WordPress design acceptance</h1><p>Production PHP and Gutenberg renderers, local fixture content; no store purchase actions.</p>
<div class="controls"><label>Theme<select id="theme" aria-label="Theme"><option>default</option><option>editorial</option><option>expressive</option></select></label><label>Layout<select id="layout" aria-label="Layout"><option>all</option><?php foreach (['split','centered','overlay','minimal','compact'] as $v) { echo '<option>' . esc_html($v) . '</option>'; } ?></select></label></div>
<main class="scope" data-client="default">
<?php foreach (['split','centered','overlay','minimal','compact'] as $variant) : ?>
<div class="case hero-case" data-case="<?php echo esc_attr($variant); ?>"><?php echo agency_component('hero', ['variant' => $variant, 'title' => 'Objects for considered everyday living', 'description' => 'Shared commerce structure with independently tunable brand direction.', 'image' => $image, 'imageAlt' => 'Local sample product', 'tone' => 'surface', 'mediaPosition' => 'start']); ?></div>
<?php endforeach; ?>
<?php foreach (['transparent','surface','muted','brand','soft','contrast'] as $tone) { echo '<div class="case tone-case">' . agency_component('hero', ['variant' => 'compact', 'title' => $tone, 'tone' => $tone]) . '</div>'; } ?>
<div class="case" id="loading-grid"><?php echo agency_component('product-grid', ['loading' => true, 'loadingCount' => 3, 'heading' => 'Loading fixture']); ?></div>
<div class="case" id="empty-grid"><?php echo agency_component('product-grid', ['products' => [], 'heading' => 'Empty fixture']); ?></div>
<div class="case" id="error-grid"><?php echo agency_component('product-grid', ['products' => [], 'errorMessage' => 'Products could not load', 'heading' => 'Error fixture']); ?></div>
<div class="case" id="focus-fixture"><?php echo agency_component('button', ['label' => 'Keyboard focus example']); echo agency_component('button', ['label' => 'Disabled example', 'disabled' => true]); echo agency_component('button', ['label' => 'Loading example', 'loading' => true]); ?></div>
<div class="case" id="faq-fixture"><?php echo agency_component('faq', ['title' => 'Disclosure fixture', 'items' => [['question' => 'Can a client change the theme?', 'answer' => 'Yes, through documented parameters and tokens.']]]); ?></div>
<?php
$ids = ['cluster','collection-grid','container','faq','feature-grid','form-validation','grid','hero','newsletter','pricing-comparison','promo-banner','section','sidebar','stack','testimonial','trust-signals'];
foreach ($ids as $id) {
    $manifest = Registry::get($id);
    echo '<div class="case hook-case" data-component="' . esc_attr($id) . '"><h2>' . esc_html($id) . ' token hooks</h2>' . agency_component($id, $manifest['examples'][0] ?? []) . '</div>';
}
?>
</main><script>
document.querySelector('#theme').addEventListener('change',e=>document.querySelector('.scope').dataset.client=e.target.value);
document.querySelector('#layout').addEventListener('change',e=>document.querySelectorAll('.hero-case').forEach(x=>x.hidden=e.target.value!=='all'&&x.dataset.case!==e.target.value));
</script></body></html>
