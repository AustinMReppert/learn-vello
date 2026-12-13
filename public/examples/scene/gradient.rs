use vello_gpu::kurbo::Rect;
use vello_gpu::peniko::{Color, Gradient};
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let rect = Rect::new(40.0, 40.0, 240.0, 160.0);
    let start = (40.0, 40.0);
    let end = (240.0, 160.0);
    let gradient = Gradient::new_linear(start, end).with_stops([
        Color::from_rgb8(14, 189, 208),
        Color::from_rgb8(95, 73, 235),
    ]);

    scene.fill(FillDraw::new(rect, &gradient));
}
