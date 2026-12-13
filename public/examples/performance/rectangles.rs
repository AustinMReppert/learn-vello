use vello_gpu::kurbo::{Affine, Rect, Shape};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let rect = Rect::new(1.0, 1.0, 9.0, 9.0);
    let path = rect.to_path(0.1);
    let color = Color::from_rgb8(95, 73, 235);
    let use_path = false;

    let tile = if use_path {
        FillDraw::new(&path, color)
    } else {
        FillDraw::new(rect, color)
    };

    for y in (0..scene.height()).step_by(10) {
        for x in (0..scene.width()).step_by(10) {
            let offset = Affine::translate((f64::from(x), f64::from(y)));
            scene.fill(tile.with_transform(offset));
        }
    }
}
