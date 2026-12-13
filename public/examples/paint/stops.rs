use vello_gpu::color::ColorSpaceTag;
use vello_gpu::kurbo::Rect;
use vello_gpu::peniko::{Color, Gradient};
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let violet = Color::from_rgb8(95, 73, 235);
    let teal = Color::from_rgb8(14, 189, 170);
    let gold = Color::from_rgb8(255, 201, 83);
    let gradient = Gradient::new_linear((30.0, 0.0), (250.0, 0.0))
        .with_stops([(0.0, violet), (0.3, teal), (1.0, gold)])
        .with_interpolation_cs(ColorSpaceTag::Oklab);

    let rect = Rect::new(30.0, 40.0, 250.0, 160.0);
    scene.fill(FillDraw::new(rect, &gradient));
}
