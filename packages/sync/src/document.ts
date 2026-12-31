// Agent edits, headless clipboard and generation read documents owned by
// sync. Keep their constructors and update codec on the same Yjs instance
// that loadDoc uses, even when the consumer has a different module root.
export {
  AbstractType,
  applyUpdate,
  Doc,
  encodeStateAsUpdate,
  encodeStateVector,
  Map,
  type Transaction,
  XmlElement,
  XmlFragment,
  XmlText,
} from "yjs";
