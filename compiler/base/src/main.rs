mod scene;

use vello_gpu::{Resources, Scene};

fn main() {
    playground::install(|scene, resources| scene::draw.record(scene, resources));
}

// Let sketches that only draw paths ignore renderer resources.
trait Draw<Args> {
    fn record(self, scene: &mut Scene, resources: &mut Resources);
}

impl<F: FnOnce(&mut Scene)> Draw<()> for F {
    fn record(self, scene: &mut Scene, _: &mut Resources) {
        self(scene);
    }
}

impl<F: FnOnce(&mut Scene, &mut Resources)> Draw<Resources> for F {
    fn record(self, scene: &mut Scene, resources: &mut Resources) {
        self(scene, resources);
    }
}
