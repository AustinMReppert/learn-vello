use vello_gpu::kurbo::{Circle, Rect, Shape, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let square = Rect::new(20.0, 20.0, 120.0, 120.0);
    let fill = Color::from_rgb8(198, 188, 255);
    scene.fill(FillDraw::new(square, fill));

    let circle = Circle::new((190.0, 70.0), 50.0);
    let outline = Color::from_rgb8(95, 73, 235);
    let stroke = Stroke::new(6.0);
    scene.stroke(StrokeDraw::new(&circle.to_path(0.1), &stroke, outline));
}
