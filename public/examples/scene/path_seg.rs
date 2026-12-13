use vello_gpu::kurbo::{BezPath, CubicBez, Line, PathSeg, QuadBez, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let a = (80.0, 140.0);
    let b = (160.0, 140.0);
    let cubic = CubicBez::new(b, (180.0, 220.0), (210.0, 220.0), (240.0, 80.0));
    let segments = [
        PathSeg::Line(Line::new((30.0, 140.0), a)),
        PathSeg::Quad(QuadBez::new(a, (120.0, 30.0), b)),
        PathSeg::Cubic(cubic),
    ];
    let path = BezPath::from_path_segments(segments.into_iter());
    let stroke = Stroke::new(8.0);
    let color = Color::from_rgb8(95, 73, 235);

    scene.stroke(StrokeDraw::new(&path, &stroke, color));
}
