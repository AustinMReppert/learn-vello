use vello_gpu::kurbo::{Rect, Shape};
use vello_gpu::peniko::{Color, Fill};
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let outer = Rect::new(40.0, 40.0, 240.0, 200.0);
    let inner = Rect::new(80.0, 80.0, 200.0, 160.0);
    let mut path = outer.to_path(0.1);
    path.extend(inner.path_elements(0.1));

    let color = Color::from_rgb8(95, 73, 235);
    let draw = FillDraw::new(&path, color).with_fill_rule(Fill::EvenOdd);
    scene.fill(draw);
}
