import { editor, languages, Range } from './vendor/monaco.js';

const keywords = 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self static struct super trait true type unsafe use where while';
const primitives = 'bool char str usize isize u8 u16 u32 u64 u128 i8 i16 i32 i64 i128 f32 f64';

// Empty parentheses mark zero-argument calls. An ellipsis puts the caret inside.
const sceneMethods = 'fill(…) stroke(…) glyph_run(…) fill_blurred_rounded_rect(…) push_clip(…) pop_clip() push_layer(…) pop_layer() width() height() reset() reset_with(…)';
const drawingMethods = [
  'with_transform(…) with_fill_rule(…) with_aliasing_threshold(…) with_blend_mode(…)',
  'with_clip(…) with_opacity(…) with_path(…) with_inverted(…)',
  'move_to(…) line_to(…) quad_to(…) curve_to(…) close_path() apply_affine(…) elements() segments()',
  'to_path(…) into_path(…) bounding_box() center() width() height() inflate(…) to_rounded_rect(…) to_ellipse()',
  'then_translate(…) then_rotate(…) then_rotate_about(…) then_scale(…) then_scale_non_uniform(…) inverse()',
  'with_stops(…) with_extend(…) with_alpha(…) multiply_alpha(…)',
  'with_caps(…) with_start_cap(…) with_end_cap(…) with_join(…) with_miter_limit(…) with_dashes(…)',
  'font_size(…) hint(…) fill_glyphs(…) stroke_glyphs(…) charmap() glyph_metrics(…) advance_width(…)',
].join(' ');
const vello = 'Scene Resources FillDraw StrokeDraw DrawShape Paint PaintRef Brush BrushRef Layer Clip BlurredRoundedRect BlurredRoundedRectDraw ResetOptions';
const kurbo = 'Affine Arc BezPath Cap Circle CubicBez Ellipse Join Line Point QuadBez Rect RoundedRect Shape Size Stroke Vec2';
const peniko = 'BlendMode Blob Color ColorStop ColorStops Compose Extend Fill FontData Gradient Mix';
const modules = {
  vello_gpu: vello + ' kurbo peniko color',
  glifo: 'Glyph', skrifa: 'FontRef MetadataProvider instance', instance: 'LocationRef Size',
  kurbo, peniko: peniko + ' color kurbo', color: 'palette AlphaColor Srgb', palette: 'css',
};
const constructors = {
  Scene: 'new(…)', FillDraw: 'new(…)', StrokeDraw: 'new(…)', BlurredRoundedRectDraw: 'new(…)',
  Paint: 'new(…) new_color(…) new_gradient(…) from(…) default()', PaintRef: 'new(…) from(…) default()',
  Clip: 'new(…)', Layer: 'default()', ResetOptions: 'default()',
  Affine: 'new(…) translate(…) rotate(…) rotate_about(…) scale(…) scale_about(…) scale_non_uniform(…) skew(…)',
  BezPath: 'new() with_capacity(…) from_svg(…)',
  Rect: 'new(…) from_points(…) from_origin_size(…) from_center_size(…)',
  RoundedRect: 'new(…) from_rect(…) from_points(…) from_origin_size(…)',
  Ellipse: 'new(…) from_rect(…) from_affine(…)',
  Color: 'new(…) from_rgb8(…) from_rgba8(…)',
  Gradient: 'new_linear(…) new_radial(…) new_two_point_radial(…) new_sweep(…)',
  ColorStop: 'from(…)', ColorStops: 'new()',
  Blob: 'new(…) from(…)', FontData: 'new(…)', FontRef: 'new(…) from_index(…)', LocationRef: 'default() new(…)',
  Arc: 'new(…)', Circle: 'new(…)', CubicBez: 'new(…)', Line: 'new(…)', QuadBez: 'new(…)',
  Point: 'new(…)', Size: 'new(…)', Vec2: 'new(…)', Stroke: 'new(…)', BlendMode: 'new(…)',
  Rc: 'new(…)', Cell: 'new(…)', Vec: 'new()', String: 'new() from(…)',
};
const variants = {
  DrawShape: 'Rect(…) Path(…)', Brush: 'Solid(…) Gradient(…)', BrushRef: 'Solid(…) Gradient(…)',
  Affine: 'IDENTITY FLIP_X FLIP_Y', Point: 'ORIGIN ZERO', Vec2: 'ZERO', Rect: 'ZERO', Size: 'ZERO',
  Cap: 'Butt Square Round', Join: 'Bevel Miter Round', Fill: 'NonZero EvenOdd', Extend: 'Pad Repeat Reflect',
  Color: 'BLACK WHITE TRANSPARENT',
  css: 'BLACK WHITE RED GREEN BLUE ORANGE GOLD YELLOW AQUA CYAN TEAL PURPLE PINK CORAL INDIGO REBECCA_PURPLE',
  Mix: 'Normal Multiply Screen Overlay Darken Lighten ColorDodge ColorBurn HardLight SoftLight Difference Exclusion Hue Saturation Color Luminosity',
  Compose: 'Clear Copy Dest SrcOver DestOver SrcIn DestIn SrcOut DestOut SrcAtop DestAtop Xor Plus PlusLighter',
};

const kind = languages.CompletionItemKind;
function entries(names, kind) {
  return names.split(' ').map(label => ({ label, kind }));
}

const sceneMembers = entries(sceneMethods, kind.Method);
const members = entries(drawingMethods + ' clone() to_string() into_iter() unwrap() unwrap_or_default()', kind.Method);
const globals = [
  ...entries(vello + ' ' + kurbo + ' ' + peniko + ' String Vec Option Result Some None Ok Err Self', kind.Struct),
  ...entries('Glyph FontRef MetadataProvider LocationRef', kind.Struct),
  ...entries('vello_gpu kurbo peniko glifo skrifa std', kind.Module),
  ...entries(keywords, kind.Keyword),
  ...entries(primitives, kind.Struct),
  ...entries('format!(…) vec!(…) println!(…) include_bytes!(…)', kind.Function),
];

function candidates(before) {
  if (before.endsWith('.')) {
    if (/(?:\.|\b\d+)\.$/.test(before)) return [];
    return /\bscene\.$/.test(before) ? sceneMembers : members;
  }
  const path = before.match(/(\w+)::$/)?.[1];
  if (path) {
    if (Object.hasOwn(modules, path)) return entries(modules[path], kind.Module);
    const items = [];
    if (Object.hasOwn(constructors, path)) items.push(...entries(constructors[path], kind.Constructor));
    if (Object.hasOwn(variants, path)) items.push(...entries(variants[path], kind.EnumMember));
    return items;
  }
  const bindings = before.matchAll(/\b(?:let(?:\s+mut)?|fn|const)\s+([a-zA-Z_]\w*)/g);
  const locals = new Set(Array.from(bindings, match => match[1]));
  if (/\bscene\s*:\s*&mut\s+(?:vello_gpu::)?Scene\b/.test(before)) locals.add('scene');
  if (/\bresources\s*:\s*&mut\s+(?:vello_gpu::)?Resources\b/.test(before)) locals.add('resources');
  return [...Array.from(locals, label => ({ label, kind: kind.Variable })), ...globals];
}

export const rustCompletions = {
  triggerCharacters: ['.', ':'],
  provideCompletionItems(model, position, context) {
    const { lineNumber, column } = position;
    const word = model.getWordAtPosition(position);
    const range = new Range(lineNumber, word?.startColumn ?? column, lineNumber, word?.endColumn ?? column);
    const before = model.getValueInRange(new Range(1, 1, lineNumber, range.startColumn));
    if (context.triggerCharacter === ':' && !before.endsWith('::')) return;
    // Check explicit triggers too, since Monaco can request them inside comments.
    const token = editor.tokenize(before + 'x', 'rust').at(-1)?.at(-1);
    if (/^(comment|string)/.test(token?.type)) return;

    const after = model.getLineContent(lineNumber).slice(range.endColumn - 1);
    const nameOnly = /\buse\s+[^;]*$/.test(before) || /^\s*\(/.test(after);
    const suggestions = candidates(before).map(({ label, kind }) => {
      const name = label.split('(')[0];
      let insertText = nameOnly ? name : label.replace('…', '$0');
      if (after.startsWith('!') && name.endsWith('!')) insertText = name.slice(0, -1);
      return {
        label, kind, range, filterText: name, insertText,
        insertTextRules: languages.CompletionItemInsertTextRule.InsertAsSnippet,
      };
    });
    return { suggestions };
  },
};
