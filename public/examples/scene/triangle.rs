use vello_gpu::kurbo::{Shape, Triangle};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let a = (140.0, 30.0);
    let b = (240.0, 200.0);
    let c = (40.0, 200.0);
    let path = Triangle::new(a, b, c).to_path(0.1);
    let color = Color::from_rgb8(95, 73, 235);

    scene.fill(FillDraw::new(&path, color));
}
