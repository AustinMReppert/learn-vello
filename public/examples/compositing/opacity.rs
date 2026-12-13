use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Layer, Scene};

pub fn draw(scene: &mut Scene) {
    let left = Rect::new(32.0, 32.0, 160.0, 112.0);
    let right = Rect::new(112.0, 48.0, 240.0, 128.0);
    let color = Color::from_rgb8(95, 73, 235);

    // Apply opacity once to the group.
    let layer = Layer::default().with_opacity(0.5);
    scene.push_layer(layer, Affine::IDENTITY);
    scene.fill(FillDraw::new(left, color));
    scene.fill(FillDraw::new(right, color));
    scene.pop_layer();

    // Apply opacity to each draw.
    let shift = Affine::translate((0.0, 120.0));
    let paint = color.with_alpha(0.5);
    scene.fill(FillDraw::new(left, paint).with_transform(shift));
    scene.fill(FillDraw::new(right, paint).with_transform(shift));
}
