import { Box3, Group, type Object3D, Vector3 } from "three";

/**
 * A model centered on its bounding box and scaled so its longest side is 1.
 * Move and scale a wrapper to preserve the model's own transform.
 * A model with no size is left unscaled.
 */
export function normalizeModel(root: Object3D): Object3D {
  const box = new Box3().setFromObject(root);
  const wrapper = new Group();
  wrapper.add(root);
  if (box.isEmpty()) {
    return wrapper;
  }
  const size = box.getSize(new Vector3());
  const longest = Math.max(size.x, size.y, size.z);
  const scale = longest > 0 ? 1 / longest : 1;
  wrapper.scale.setScalar(scale);
  wrapper.position.copy(box.getCenter(new Vector3())).multiplyScalar(-scale);
  return wrapper;
}
