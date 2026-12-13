use vello_gpu::kurbo::Rect;
use vello_gpu::peniko::{Color, Extend, Gradient};
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let teal = Color::from_rgb8(14, 189, 208);
    let violet = Color::from_rgb8(95, 73, 235);
    let modes = [Extend::Pad, Extend::Repeat, Extend::Reflect];

    for (i, mode) in modes.into_iter().enumerate() {
        let y = 32.0 + i as f64 * 64.0;
        let rect = Rect::new(24.0, y, 248.0, y + 48.0);
        let gradient = Gradient::new_linear((80.0, y), (136.0, y))
            .with_stops([teal, violet])
            .with_extend(mode);
        scene.fill(FillDraw::new(rect, &gradient));
    }
}
