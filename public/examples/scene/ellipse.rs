use vello_gpu::kurbo::{Ellipse, Shape};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let ellipse = Ellipse::new((140.0, 120.0), (100.0, 60.0), 0.4);
    let path = ellipse.to_path(0.1);
    let color = Color::from_rgb8(95, 73, 235);

    scene.fill(FillDraw::new(&path, color));
}
