use glifo::Glyph;
use skrifa::{FontRef, MetadataProvider};
use std::sync::{Arc, LazyLock};
use vello_gpu::kurbo::Affine;
use vello_gpu::peniko::{Blob, Color, FontData};
use vello_gpu::{Resources, Scene};

pub fn draw(scene: &mut Scene, resources: &mut Resources) {
    let glyphs = position_glyphs(&FONT);
    let color = Color::from_rgb8(95, 73, 235);
    scene
        .glyph_run(resources, &FONT, color, Affine::IDENTITY)
        .font_size(88.0)
        .fill_glyphs(glyphs.into_iter())
        .unwrap();
}

fn position_glyphs(font: &FontData) -> [Glyph; 2] {
    let face = FontRef::new(font.data.as_ref()).unwrap();
    let chars = face.charmap();
    [('A', 40.0), ('B', 100.0)].map(|(ch, x)| Glyph {
        id: chars.map(ch).unwrap_or_default().to_u32(),
        x,
        y: 120.0,
    })
}

static FONT: LazyLock<FontData> = LazyLock::new(|| {
    let bytes: &[u8] = include_bytes!("Roboto-Regular.ttf");
    FontData::new(Blob::new(Arc::new(bytes)), 0)
});
