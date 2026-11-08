(function (blocks, element, blockEditor, components, i18n) {
    'use strict';

    var el = element.createElement;
    var __ = i18n.__;
    var useBlockProps = blockEditor.useBlockProps;
    var RichText = blockEditor.RichText;
    var InspectorControls = blockEditor.InspectorControls;
    var PanelBody = components.PanelBody;
    var TextControl = components.TextControl;

    blocks.registerBlockType('agency/cta', {
        attributes: {
            heading: { type: 'string', default: '' },
            body: { type: 'string', default: '' },
            buttonLabel: { type: 'string', default: '' },
            buttonUrl: { type: 'string', default: '' }
        },

        edit: function (props) {
            var attributes = props.attributes;
            var setAttributes = props.setAttributes;
            var blockProps = useBlockProps({ className: 'agency-cta' });

            var inspector = el(
                InspectorControls,
                {},
                el(
                    PanelBody,
                    { title: __('Button', 'agency-blocks'), initialOpen: true },
                    el(TextControl, {
                        label: __('Button label', 'agency-blocks'),
                        value: attributes.buttonLabel,
                        onChange: function (value) { setAttributes({ buttonLabel: value }); }
                    }),
                    el(TextControl, {
                        label: __('Button URL', 'agency-blocks'),
                        type: 'url',
                        value: attributes.buttonUrl,
                        onChange: function (value) { setAttributes({ buttonUrl: value }); }
                    })
                )
            );

            return el(
                'section',
                blockProps,
                inspector,
                el(
                    'div',
                    { className: 'agency-cta__inner' },
                    el(RichText, {
                        tagName: 'h2',
                        identifier: 'heading',
                        className: 'agency-cta__heading',
                        value: attributes.heading,
                        placeholder: __('Call to action heading', 'agency-blocks'),
                        onChange: function (value) { setAttributes({ heading: value }); }
                    }),
                    el(RichText, {
                        tagName: 'div',
                        identifier: 'body',
                        className: 'agency-cta__body',
                        value: attributes.body,
                        placeholder: __('Short supporting copy', 'agency-blocks'),
                        onChange: function (value) { setAttributes({ body: value }); }
                    }),
                    el(
                        'p',
                        { className: 'agency-cta__actions' },
                        el(
                            'span',
                            { className: 'agency-button agency-button--primary' },
                            attributes.buttonLabel || __('Button label', 'agency-blocks')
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
