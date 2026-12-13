use vello_gpu::filter_effects::{EdgeMode, Filter, FilterGraph, FilterPrimitive};
use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Layer, Scene};

pub fn draw(scene: &mut Scene) {
    let mut graph = FilterGraph::new();
    let blur = FilterPrimitive::gaussian_blur(6.0, EdgeMode::None);
    graph.add(blur, None);
    graph.add(FilterPrimitive::Offset { dx: 48.0, dy: 24.0 }, None);

    let filter = Filter {
        graph: graph.into(),
    };
    let layer = Layer::default().with_filter(filter);
    let rect = Rect::new(32.0, 32.0, 176.0, 144.0);
    scene.push_layer(layer, Affine::IDENTITY);
    scene.fill(FillDraw::new(rect, Color::from_rgb8(95, 73, 235)));
    scene.pop_layer();
}
