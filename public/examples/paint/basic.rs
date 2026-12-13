use vello_gpu::kurbo::{Rect, Stroke};
use vello_gpu::peniko::{Color, Gradient};
use vello_gpu::{FillDraw, Paint, Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let gradient = Gradient::new_linear((40.0, 0.0), (240.0, 0.0)).with_stops([
        Color::from_rgb8(14, 189, 208),
        Color::from_rgb8(95, 73, 235),
    ]);
    let paint = Paint::new_gradient(gradient);

    let top = Rect::new(40.0, 40.0, 240.0, 110.0);
    let bottom = Rect::new(46.0, 136.0, 234.0, 194.0);
    let stroke = Stroke::new(12.0);

    scene.fill(FillDraw::new(top, &paint));
    scene.stroke(StrokeDraw::new(bottom, &stroke, &paint));
}
