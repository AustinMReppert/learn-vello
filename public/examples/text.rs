use std::sync::{Arc, LazyLock};

use glifo::Glyph;
use skrifa::instance::{LocationRef, Size};
use skrifa::{FontRef, MetadataProvider};
use vello_gpu::kurbo::Affine;
use vello_gpu::peniko::{Blob, Color, FontData};
use vello_gpu::{Resources, Scene};

// Keep one font so Vello can reuse glyphs across frames.
static FONT: LazyLock<FontData> = LazyLock::new(|| {
    let bytes: &[u8] = include_bytes!("Roboto-Regular.ttf");
    FontData::new(Blob::new(Arc::new(bytes)), 0)
});

pub fn draw(scene: &mut Scene, resources: &mut Resources) {
    let text = "Hello, Vello!";
    let face = FontRef::new(FONT.data.as_ref()).unwrap();
    let chars = face.charmap();

    let w = f32::from(scene.width());
    let h = f32::from(scene.height());
    let size = (w / 7.0).min(h * 0.6);
    let metrics = face.glyph_metrics(Size::new(size), LocationRef::default());

    // Lay out one line of simple Latin text using the font's advances.
    let mut x = 0.0;
    let mut glyphs = Vec::new();
    for ch in text.chars() {
        let id = chars.map(ch).unwrap_or_default();
        glyphs.push(Glyph {
            id: id.to_u32(),
            x,
            y: 0.0,
        });
        x += metrics.advance_width(id).unwrap_or_default();
    }

    let origin = ((w - x) / 2.0, h / 2.0 + size * 0.33);
    let transform = Affine::translate((f64::from(origin.0), f64::from(origin.1)));
    let ink = Color::from_rgb8(95, 73, 235);
    scene
        .glyph_run(resources, &FONT, ink, transform)
        .font_size(size)
        .fill_glyphs(glyphs.into_iter())
        .unwrap();
}
