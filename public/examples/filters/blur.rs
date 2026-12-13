use vello_gpu::filter_effects::{Filter, FilterFunction};
use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Layer, Scene};

pub fn draw(scene: &mut Scene) {
    let blur = Filter::from_function(FilterFunction::Blur { radius: 8.0 });
    let layer = Layer::default().with_filter(blur);
    let rect = Rect::new(48.0, 48.0, 232.0, 176.0);
    let color = Color::from_rgb8(95, 73, 235);

    scene.push_layer(layer, Affine::IDENTITY);
    scene.fill(FillDraw::new(rect, color));
    scene.pop_layer();
}
