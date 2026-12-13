use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::{Color, Gradient};
use vello_gpu::{FillDraw, PaintRef, Scene};

pub fn draw(scene: &mut Scene) {
    let teal = Color::from_rgb8(14, 189, 208);
    let violet = Color::from_rgb8(95, 73, 235);
    let gradient = Gradient::new_linear((0.0, 0.0), (1.0, 0.0)).with_stops([teal, violet]);

    let rect = Rect::new(40.0, 40.0, 240.0, 160.0);
    let transform = Affine::translate((rect.x0, rect.y0))
        * Affine::scale_non_uniform(rect.width(), rect.height());
    let paint = PaintRef::from(&gradient).with_transform(transform);

    scene.fill(FillDraw::new(rect, paint));
}
