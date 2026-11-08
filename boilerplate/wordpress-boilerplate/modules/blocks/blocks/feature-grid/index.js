(function (blocks, element, blockEditor, components, i18n) {
    'use strict';

    var el = element.createElement;
    var __ = i18n.__;
    var useBlockProps = blockEditor.useBlockProps;
    var RichText = blockEditor.RichText;
    var Button = components.Button;
    var TextControl = components.TextControl;
    var TextareaControl = components.TextareaControl;

    function itemValue(item, key) {
        return item && typeof item === 'object' && typeof item[key] === 'string' ? item[key] : '';
    }

    blocks.registerBlockType('agency/feature-grid', {
        attributes: {
            heading: { type: 'string', default: '' },
            intro: { type: 'string', default: '' },
            items: { type: 'array', default: [] }
        },

        edit: function (props) {
            var attributes = props.attributes;
            var setAttributes = props.setAttributes;
            var items = Array.isArray(attributes.items) ? attributes.items : [];
            var blockProps = useBlockProps({ className: 'agency-feature-grid' });

            function updateItem(index, key, value) {
                var next = items.map(function (item, itemIndex) {
                    if (itemIndex !== index) {
                        return item;
                    }
                    var copy = {
                        title: itemValue(item, 'title'),
                        body: itemValue(item, 'body'),
                        icon: itemValue(item, 'icon')
                    };
                    copy[key] = value;
                    return copy;
                });
                setAttributes({ items: next });
            }

            function removeItem(index) {
                setAttributes({
                    items: items.filter(function (item, itemIndex) {
                        return itemIndex !== index;
                    })
                });
            }

            function addItem() {
                setAttributes({
                    items: items.concat([{ title: '', body: '', icon: '' }])
                });
            }

            var rows = items.map(function (item, index) {
                return el(
                    'li',
                    { key: 'feature-' + index, className: 'agency-feature-grid__item agency-feature-grid__item--editor' },
                    el(
                        'div',
                        { className: 'agency-feature-grid__editor-head' },
                        el('strong', {}, __('Feature', 'agency-blocks') + ' ' + (index + 1)),
                        el(
                            Button,
                            {
                                variant: 'tertiary',
                                isDestructive: true,
                                onClick: function () { removeItem(index); }
                            },
                            __('Remove', 'agency-blocks')
                        )
                    ),
                    el(TextControl, {
                        label: __('Title', 'agency-blocks'),
                        value: itemValue(item, 'title'),
                        onChange: function (value) { updateItem(index, 'title', value); }
                    }),
                    el(TextareaControl, {
                        label: __('Body', 'agency-blocks'),
                        value: itemValue(item, 'body'),
                        onChange: function (value) { updateItem(index, 'body', value); }
                    }),
                    el(TextControl, {
                        label: __('Icon', 'agency-blocks'),
                        help: __('Short text or emoji, for example 01, ★ or →. Rendered as text.', 'agency-blocks'),
                        value: itemValue(item, 'icon'),
                        onChange: function (value) { updateItem(index, 'icon', value); }
                    })
                );
            });

            return el(
                'section',
                blockProps,
                el(
                    'div',
                    { className: 'agency-feature-grid__inner' },
                    el(RichText, {
                        tagName: 'h2',
                        identifier: 'heading',
                        className: 'agency-feature-grid__heading',
                        value: attributes.heading,
                        placeholder: __('Section heading', 'agency-blocks'),
                        onChange: function (value) { setAttributes({ heading: value }); }
                    }),
                    el(RichText, {
                        tagName: 'div',
                        identifier: 'intro',
                        className: 'agency-feature-grid__intro',
                        value: attributes.intro,
                        placeholder: __('Optional introduction', 'agency-blocks'),
                        onChange: function (value) { setAttributes({ intro: value }); }
                    }),
                    el('ul', { className: 'agency-feature-grid__items' }, rows),
                    el(
                        'div',
                        { className: 'agency-feature-grid__editor-add' },
                        el(Button, { variant: 'secondary', onClick: addItem }, __('Add feature', 'agency-blocks'))
                    )
                )
            );
        },

        save: function () {
            return null;
        }
    });
})(window.wp.blocks, window.wp.element, window.wp.blockEditor, window.wp.components, window.wp.i18n);
