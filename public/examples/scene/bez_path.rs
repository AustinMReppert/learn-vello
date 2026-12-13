use vello_gpu::kurbo::BezPath;
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let mut path = BezPath::new();
    path.move_to((40.0, 180.0));
    path.line_to((40.0, 80.0));
    path.quad_to((100.0, 10.0), (160.0, 80.0));
    path.curve_to((240.0, 40.0), (260.0, 150.0), (220.0, 180.0));
    path.close_path();
    let color = Color::from_rgb8(95, 73, 235);

    scene.fill(FillDraw::new(&path, color));
}
