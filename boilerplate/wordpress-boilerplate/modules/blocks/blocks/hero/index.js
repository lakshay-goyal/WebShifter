(function (blocks, element, blockEditor, components, i18n) {
    'use strict';

    var el = element.createElement;
    var __ = i18n.__;
    var useBlockProps = blockEditor.useBlockProps;
    var RichText = blockEditor.RichText;
    var InspectorControls = blockEditor.InspectorControls;
    var PanelBody = components.PanelBody;
    var TextControl = components.TextControl;
    var SelectControl = components.SelectControl;

    blocks.registerBlockType('agency/hero', {
        attributes: {
            eyebrow: { type: 'string', default: '' },
            heading: { type: 'string', default: '' },
            body: { type: 'string', default: '' },
            primaryLabel: { type: 'string', default: '' },
            primaryUrl: { type: 'string', default: '' },
            secondaryLabel: { type: 'string', default: '' },
            secondaryUrl: { type: 'string', default: '' },
            variant: { type: 'string', default: 'default' }
        },

        edit: function (props) {
            var attributes = props.attributes;
            var setAttributes = props.setAttributes;
            var variant = attributes.variant === 'primary' ? 'primary' : 'default';
            var blockProps = useBlockProps({
                className: 'agency-hero agency-hero--' + variant
            });

            var inspector = el(
                InspectorControls,
                {},
                el(
                    PanelBody,
                    { title: __('Hero links', 'agency-blocks'), initialOpen: true },
                    el(TextControl, {
                        label: __('Primary label', 'agency-blocks'),
                        value: attributes.primaryLabel,
                        onChange: function (value) { setAttributes({ primaryLabel: value }); }
                    }),
                    el(TextControl, {
                        label: __('Primary URL', 'agency-blocks'),
                        type: 'url',
                        value: attributes.primaryUrl,
                        onChange: function (value) { setAttributes({ primaryUrl: value }); }
                    }),
                    el(TextControl, {
                        label: __('Secondary label', 'agency-blocks'),
                        value: attributes.secondaryLabel,
                        onChange: function (value) { setAttributes({ secondaryLabel: value }); }
                    }),
                    el(TextControl, {
                        label: __('Secondary URL', 'agency-blocks'),
                        type: 'url',
                        value: attributes.secondaryUrl,
                        onChange: function (value) { setAttributes({ secondaryUrl: value }); }
                    }),
                    el(SelectControl, {
                        label: __('Variant', 'agency-blocks'),
                        value: variant,
                        options: [
                            { label: __('Default', 'agency-blocks'), value: 'default' },
                            { label: __('Primary', 'agency-blocks'), value: 'primary' }
                        ],
                        onChange: function (value) { setAttributes({ variant: value }); }
                    })
                )
            );

            return el(
                'section',
                blockProps,
                inspector,
                el(
                    'div',
                    { className: 'agency-hero__inner' },
                    el(RichText, {
                        tagName: 'p',
                        identifier: 'eyebrow',
                        className: 'agency-hero__eyebrow',
                        value: attributes.eyebrow,
                        placeholder: __('Eyebrow', 'agency-blocks'),
                        onChange: function (value) { setAttributes({ eyebrow: value }); }
                    }),
                    el(RichText, {
                        tagName: 'h2',
                        identifier: 'heading',
                        className: 'agency-hero__heading',
                        value: attributes.heading,
                        placeholder: __('Hero heading', 'agency-blocks'),
                        onChange: function (value) { setAttributes({ heading: value }); }
                    }),
                    el(RichText, {
                        tagName: 'div',
                        identifier: 'body',
                        className: 'agency-hero__body',
                        value: attributes.body,
                        placeholder: __('Supporting copy', 'agency-blocks'),
                        onChange: function (value) { setAttributes({ body: value }); }
                    }),
                    el(
                        'div',
                        { className: 'agency-hero__actions' },
                        el(
                            'span',
                            { className: 'agency-button agency-button--primary' },
                            attributes.primaryLabel || __('Primary button', 'agency-blocks')
                        ),
                        el(
                            'span',
                            { className: 'agency-button agency-button--secondary' },
                            attributes.secondaryLabel || __('Secondary button', 'agency-blocks')
                        )
                    )
                )
            );
        },

        save: function () {
            return null;
        }
    });
})(window.wp.blocks, window.wp.element, window.wp.blockEditor, window.wp.components, window.wp.i18n);
