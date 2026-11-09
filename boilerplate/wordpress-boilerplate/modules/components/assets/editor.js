/**
 * Agency UI Components — shared Gutenberg editor experience.
 *
 * The PHP registry localises one definition per component. This file registers
 * every block and generates its inspector controls from the manifest, so a new
 * component needs no JavaScript.
 */
(function (wp) {
    'use strict';

    if (!wp || !wp.blocks || !wp.element || !wp.blockEditor) {
        return;
    }

    var el = wp.element.createElement;
    var Fragment = wp.element.Fragment;
    var useState = wp.element.useState;
    var useEffect = wp.element.useEffect;
    var __ = wp.i18n.__;

    var registerBlockType = wp.blocks.registerBlockType;
    var getBlockType = wp.blocks.getBlockType;

    var InspectorControls = wp.blockEditor.InspectorControls;
    var useBlockProps = wp.blockEditor && wp.blockEditor.useBlockProps;

    var components = wp.components || {};
    var PanelBody = components.PanelBody;
    var TextControl = components.TextControl;
    var TextareaControl = components.TextareaControl;
    var ToggleControl = components.ToggleControl;
    var SelectControl = components.SelectControl;
    var RangeControl = components.RangeControl;
    var Notice = components.Notice;

    var serverSideRender = wp.serverSideRender;
    var ServerSideRender = serverSideRender && (serverSideRender.default || serverSideRender.ServerSideRender || serverSideRender);

    var definitions = window.agencyUiComponents || [];
    var config = window.agencyUiEditorConfig || {};
    var iconNames = window.agencyUiIcons || [];

    function iconOptions() {
        var options = [{ label: __('None', 'agency-components'), value: '' }];
        iconNames.forEach(function (name) {
            options.push({ label: name.replace(/-/g, ' '), value: name });
        });

        return options;
    }

    function isJsonContainer(value) {
        return Array.isArray(value) || (value !== null && typeof value === 'object');
    }

    function JsonControl(props) {
        var value = props.value;
        var serialised = JSON.stringify(isJsonContainer(value) ? value : {}, null, 2);
        var textState = useState(serialised);
        var text = textState[0];
        var setText = textState[1];
        var errorState = useState('');
        var error = errorState[0];
        var setError = errorState[1];

        useEffect(function () {
            setText(JSON.stringify(isJsonContainer(value) ? value : {}, null, 2));
        }, [serialised]);

        function handleChange(next) {
            setText(next);
            try {
                var parsed = JSON.parse(next || '{}');
                if (!isJsonContainer(parsed)) {
                    setError(__('Enter a JSON array or object.', 'agency-components'));
                    return;
                }
                setError('');
                props.onChange(parsed);
            } catch (exception) {
                setError(exception.message);
            }
        }

        return el(
            Fragment,
            {},
            el(TextareaControl, {
                label: props.label,
                help: props.help || __('Edit this value as JSON.', 'agency-components'),
                value: text,
                rows: 6,
                onChange: handleChange
            }),
            error ? el('p', { className: 'agency-ui-editor-json-error' }, error) : null
        );
    }

    function controlFor(entry, value, onChange) {
        var type = entry.type || 'string';
        var label = entry.label || entry.name;
        var help = entry.description || '';
        var key = entry.name;

        if (type === 'boolean') {
            return el(ToggleControl, {
                key: key,
                label: label,
                help: help,
                checked: Boolean(value),
                onChange: onChange
            });
        }

        if (type === 'array' || type === 'object') {
            return el(JsonControl, {
                key: key,
                label: label,
                help: help,
                value: value,
                onChange: onChange
            });
        }

        if (type === 'number' || type === 'integer') {
            if (typeof entry.min === 'number' && typeof entry.max === 'number') {
                return el(RangeControl, {
                    key: key,
                    label: label,
                    help: help,
                    value: Number(value),
                    min: entry.min,
                    max: entry.max,
                    step: entry.step || (type === 'integer' ? 1 : 0.1),
                    onChange: function (next) { onChange(Number(next)); }
                });
            }
            return el(TextControl, {
                key: key,
                label: label,
                help: help,
                type: 'number',
                value: value === undefined || value === null ? '' : String(value),
                onChange: function (next) {
                    var number = parseFloat(next);
                    onChange(Number.isNaN(number) ? 0 : number);
                }
            });
        }

        if (entry.values && entry.values.length) {
            if (entry.control === 'icon') {
                return el(SelectControl, {
                    key: key,
                    label: label,
                    help: help,
                    value: value,
                    options: iconOptions(),
                    onChange: onChange
                });
            }
            return el(SelectControl, {
                key: key,
                label: label,
                help: help,
                value: value,
                options: entry.values.map(function (candidate) {
                    return { label: String(candidate), value: String(candidate) };
                }),
                onChange: onChange
            });
        }

        if (entry.control === 'icon') {
            return el(SelectControl, {
                key: key,
                label: label,
                help: help,
                value: value,
                options: iconOptions(),
                onChange: onChange
            });
        }

        if (entry.control === 'textarea' || entry.format === 'html') {
            return el(TextareaControl, {
                key: key,
                label: label,
                help: help,
                value: value,
                rows: 4,
                onChange: onChange
            });
        }

        return el(TextControl, {
            key: key,
            label: label,
            help: help,
            type: entry.control === 'url' ? 'url' : 'text',
            value: value,
            onChange: onChange
        });
    }

    function Preview(props) {
        var definition = props.definition;
        var attributes = props.attributes;
        var serialised = JSON.stringify(attributes);
        var debouncedState = useState(attributes);
        var debounced = debouncedState[0];
        var setDebounced = debouncedState[1];

        useEffect(function () {
            var timer = window.setTimeout(function () {
                setDebounced(attributes);
            }, 250);

            return function () {
                window.clearTimeout(timer);
            };
        }, [serialised]);

        if (!config.preview || !ServerSideRender) {
            return el(
                'div',
                { className: 'agency-ui-editor-placeholder' },
                el('strong', {}, definition.title),
                el('p', {}, definition.description || __('Preview disabled.', 'agency-components'))
            );
        }

        return el(ServerSideRender, {
            block: definition.blockName,
            attributes: debounced,
            className: 'agency-ui-editor-preview'
        });
    }

    function editFactory(definition) {
        return function edit(props) {
            var attributes = props.attributes;
            var setAttributes = props.setAttributes;
            var blockProps = useBlockProps ? useBlockProps({ className: 'agency-ui-editor-block' }) : { className: 'agency-ui-editor-block' };

            var contentControls = (definition.slots || []).map(function (entry) {
                return controlFor(entry, attributes[entry.name], function (next) {
                    var update = {};
                    update[entry.name] = next;
                    setAttributes(update);
                });
            });

            var appearanceControls = (definition.props || []).map(function (entry) {
                return controlFor(entry, attributes[entry.name], function (next) {
                    var update = {};
                    update[entry.name] = next;
                    setAttributes(update);
                });
            });

            var panels = [];
            if (contentControls.length) {
                panels.push(el(PanelBody, { key: 'content', title: __('Content', 'agency-components'), initialOpen: true }, contentControls));
            }
            if (appearanceControls.length) {
                panels.push(el(PanelBody, { key: 'appearance', title: __('Appearance', 'agency-components'), initialOpen: true }, appearanceControls));
            }

            return el(
                Fragment,
                {},
                el(InspectorControls, {}, panels),
                el('div', blockProps, el(Preview, { definition: definition, attributes: attributes }))
            );
        };
    }

    definitions.forEach(function (definition) {
        if (!definition || !definition.blockName || getBlockType(definition.blockName)) {
            return;
        }

        registerBlockType(definition.blockName, {
            apiVersion: 3,
            title: definition.title,
            category: definition.category || config.category || 'agency-ui',
            icon: definition.icon || 'block-default',
            description: definition.description || '',
            keywords: definition.keywords || [],
            attributes: definition.attributes || {},
            supports: definition.supports || { html: false },
            edit: editFactory(definition),
            save: function () {
                return null;
            }
        });
    });
})(window.wp);
