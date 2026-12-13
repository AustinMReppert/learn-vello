use std::sync::Arc;
use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::{ImageQuality, ImageSampler};
use vello_gpu::{FillDraw, Image, ImageSource, Paint, Pixmap, Scene};

pub fn draw(scene: &mut Scene) {
    let mut pixels = Pixmap::new(2, 2);
    pixels.data_as_u8_slice_mut().copy_from_slice(&[
        95, 73, 235, 255, 14, 189, 208, 255, 14, 189, 208, 255, 95, 73, 235, 255,
    ]);
    let source = ImageSource::Pixmap(Arc::new(pixels));
    let rect = Rect::new(0.0, 0.0, 72.0, 72.0);

    for (x, quality) in [
        (20.0, ImageQuality::Low),
        (104.0, ImageQuality::Medium),
        (188.0, ImageQuality::High),
    ] {
        let image = Image {
            image: source.clone(),
            sampler: ImageSampler::new().with_quality(quality),
        };
        let paint = Paint::new_image(image).with_transform(Affine::scale(36.0));
        let position = Affine::translate((x, 40.0));
        scene.fill(FillDraw::new(rect, &paint).with_transform(position));
    }
}
