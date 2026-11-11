(function (wp) {
  'use strict';
  var el = wp.element.createElement;
  function NavigationControl(props) {
    var menus = wp.data.useSelect(function (select) { return select('core').getEntityRecords('postType', 'wp_navigation', {per_page: 100}); }, []);
    return el('div', {}, el(wp.components.SelectControl, {label: props.field.label, value: props.value || 0, options: [{label: 'Use native default navigation', value: 0}].concat((menus || []).map(function (menu) { return {label: (menu.title && menu.title.raw) || ('Menu ' + menu.id), value: menu.id}; })), onChange: function (value) { props.update(Number(value)); }}), el(wp.components.Button, {href: window.agencyStorefrontNavigationUrl, target: '_blank', variant: 'link'}, 'Edit navigation in Site Editor'));
  }
  function JsonControl(props) {
    var state = wp.element.useState(JSON.stringify(props.value || (props.field.type === 'array' ? [] : {}), null, 2));
    var error = wp.element.useState('');
    wp.element.useEffect(function () { state[1](JSON.stringify(props.value || (props.field.type === 'array' ? [] : {}), null, 2)); error[1](''); }, [props.value]);
    return el(wp.components.TextareaControl, {
      label: props.field.label || props.name, value: state[0], help: error[0] || props.field.help,
      onChange: function (value) {
        state[1](value);
        try {
          var parsed = JSON.parse(value);
          if (props.field.type === 'array' ? !Array.isArray(parsed) : !parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('Unexpected type');
          error[1](''); props.update(parsed);
        } catch (_) { error[1]('Enter a valid JSON ' + props.field.type + '. The last valid value is preserved.'); }
      }
    });
  }
  function control(name, field, attributes, setAttributes) {
    var value = attributes[name];
    var update = function (next) { var patch = {}; patch[name] = next; setAttributes(patch); };
    var common = {key: name, label: field.label || name, help: field.help};
    if (field.format === 'navigation') return el(NavigationControl, {key: name, field: field, value: value, update: update});
    if (field.enum) return el(wp.components.SelectControl, Object.assign(common, {
      value: value === undefined ? '' : value,
      options: [{label: 'Use section default', value: ''}].concat(field.enum.map(function (option) { return {label: String(option), value: option}; })),
      onChange: function (next) { update(next === '' ? undefined : next); }
    }));
    if (field.type === 'boolean') return el(wp.components.ToggleControl, Object.assign(common, {checked: !!value, onChange: update}));
    if (field.type === 'array' || field.type === 'object') return el(JsonControl, {key: name, name: name, field: field, value: value, update: update});
    if (field.type === 'integer' || field.type === 'number') return el(wp.components.TextControl, Object.assign(common, {
      type: 'number', min: field.minimum, max: field.maximum, value: value === undefined ? '' : value,
      onChange: function (next) { update(next === '' ? undefined : Math.max(field.minimum || 0, Math.min(field.maximum || Number.MAX_SAFE_INTEGER, field.type === 'integer' ? parseInt(next, 10) || 0 : Number(next) || 0))); }
    }));
    var input = el(field.format === 'html' ? wp.components.TextareaControl : wp.components.TextControl, Object.assign(common, {
      value: value || '', onChange: update, type: field.format === 'url' || field.format === 'image' ? 'url' : 'text'
    }));
    if (field.format !== 'image') return input;
    return el('div', {key: name}, input, el(wp.blockEditor.MediaUploadCheck, {}, el(wp.blockEditor.MediaUpload, {
      allowedTypes: ['image'], onSelect: function (media) { update(media.url); },
      render: function (media) { return el(wp.components.Button, {variant: 'secondary', onClick: media.open}, 'Choose image'); }
    })));
  }
  Object.entries(window.agencyStorefrontSections || {}).forEach(function (entry) {
    var name = 'agency-storefront/' + entry[0];
    var definition = entry[1];
    var attributes = {};
    Object.entries(definition.attributes).forEach(function (entry) {
      attributes[entry[0]] = {};
      ['type', 'default', 'enum', 'items'].forEach(function (key) { if (entry[1][key] !== undefined) attributes[entry[0]][key] = entry[1][key]; });
    });
    wp.blocks.registerBlockType(name, {
      title: definition.title, category: 'agency-commerce', icon: 'store', apiVersion: 3,
      attributes: attributes, supports: {html: false, align: ['wide', 'full']},
      edit: function (props) {
        var controls = Object.entries(definition.attributes).map(function (field) { return control(field[0], field[1], props.attributes, props.setAttributes); });
        return el('div', wp.blockEditor.useBlockProps(),
          el(wp.blockEditor.InspectorControls, {}, el(wp.components.PanelBody, {title: definition.title + ' settings'}, controls.length ? controls : el('p', {}, 'This section uses the native store configuration.'))),
          el(wp.serverSideRender.default || wp.serverSideRender, {block: name, attributes: props.attributes}));
      }, save: function () { return null; }
    });
  });
})(window.wp);
