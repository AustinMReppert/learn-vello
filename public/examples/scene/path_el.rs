use vello_gpu::kurbo::{PathEl, Shape};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let elements = [
        PathEl::MoveTo((40.0, 40.0).into()),
        PathEl::LineTo((160.0, 40.0).into()),
        PathEl::LineTo((240.0, 180.0).into()),
        PathEl::LineTo((120.0, 180.0).into()),
        PathEl::ClosePath,
    ];
    let path = elements.to_path(0.1);
    let color = Color::from_rgb8(95, 73, 235);

    scene.fill(FillDraw::new(&path, color));
}
