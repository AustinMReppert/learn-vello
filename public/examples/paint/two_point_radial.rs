use vello_gpu::kurbo::{Circle, Shape};
use vello_gpu::peniko::{Color, Gradient};
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let start = (100.0, 96.0);
    let end = (136.0, 136.0);
    let path = Circle::new(end, 100.0).to_path(0.1);
    let gradient = Gradient::new_two_point_radial(start, 12.0, end, 100.0).with_stops([
        Color::from_rgb8(255, 221, 128),
        Color::from_rgb8(231, 86, 102),
        Color::from_rgb8(95, 73, 235),
    ]);

    scene.fill(FillDraw::new(&path, &gradient));
}
