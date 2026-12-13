use vello_gpu::kurbo::{RoundedRect, Shape};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let radii = (8.0, 16.0, 32.0, 48.0);
    let rect = RoundedRect::new(40.0, 40.0, 240.0, 180.0, radii);
    let path = rect.to_path(0.1);
    let color = Color::from_rgb8(95, 73, 235);

    scene.fill(FillDraw::new(&path, color));
}
