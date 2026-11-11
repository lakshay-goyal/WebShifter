(function(wp) {
  'use strict';
  var el = wp.element.createElement;
  Object.entries(window.agencyStorefrontSections || {}).forEach(function(entry) {
    var name = 'agency-storefront/' + entry[0];
    wp.blocks.registerBlockType(name, {
      title: entry[1], category: 'agency-commerce', icon: 'store', apiVersion: 3,
      attributes: {title: {type:'string',default:''},limit:{type:'integer',default:8},productId:{type:'integer',default:0}},
      edit: function(props) {
        return el('div', wp.blockEditor.useBlockProps(),
          el(wp.blockEditor.InspectorControls, {}, el(wp.components.PanelBody, {title:'Section settings'},
            el(wp.components.TextControl, {label:'Heading',value:props.attributes.title,onChange:function(title){props.setAttributes({title:title});}}),
            el(wp.components.RangeControl, {label:'Product limit',min:1,max:24,value:props.attributes.limit,onChange:function(limit){props.setAttributes({limit:limit});}}),
            el(wp.components.TextControl, {label:'Product ID (0 uses current product)',type:'number',value:props.attributes.productId,onChange:function(id){props.setAttributes({productId:Number(id)||0});}}))),
          el(wp.serverSideRender.default || wp.serverSideRender, {block:name,attributes:props.attributes}));
      }, save:function(){return null;}
    });
  });
})(window.wp);
