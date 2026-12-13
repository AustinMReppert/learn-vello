use std::sync::LazyLock;
use vello_gpu::kurbo::{Affine, BezPath, Circle, Shape};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

static DOT: LazyLock<BezPath> = LazyLock::new(|| Circle::new((0.0, 0.0), 14.0).to_path(0.1));

pub fn draw(scene: &mut Scene) {
    let color = Color::from_rgb8(95, 73, 235);
    let dot = FillDraw::new(&*DOT, color);

    for i in 0..6 {
        let x = 30.0 + f64::from(i) * 40.0;
        let position = Affine::translate((x, 80.0));
        scene.fill(dot.with_transform(position));
    }
}
