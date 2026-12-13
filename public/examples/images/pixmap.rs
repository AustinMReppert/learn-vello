use std::sync::Arc;
use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::{ImageQuality, ImageSampler};
use vello_gpu::{FillDraw, Image, ImageSource, Paint, PixelMetadata, Pixmap, Scene};

pub fn draw(scene: &mut Scene) {
    let pixels = vec![
        95, 73, 235, 255, 14, 189, 208, 255, 255, 182, 65, 255, 239, 83, 129, 255,
    ];
    let pixmap = Pixmap::from_parts(pixels, 2, 2, PixelMetadata::default());
    let image = Image {
        image: ImageSource::Pixmap(Arc::new(pixmap)),
        sampler: ImageSampler::new().with_quality(ImageQuality::Low),
    };

    let rect = Rect::new(40.0, 40.0, 232.0, 232.0);
    let transform = Affine::translate((40.0, 40.0)) * Affine::scale(96.0);
    let paint = Paint::new_image(image).with_transform(transform);
    scene.fill(FillDraw::new(rect, &paint));
}
