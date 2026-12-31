import { SegmentedControl } from "@splayflo/uikit";
import { FIELD_LABEL_CLASS } from "./fieldLabelClass";

const AUTO = "auto";

export function SegmentedField(props: {
  label: string;
  /** Contract enums are literal values; Reset owns removing an override. */
  exactOptions?: boolean;
  /** The text each option shows, when it is not the value itself. */
  optionLabel?: (option: string) => string;
  /** One line of help under the control. */
  hint?: string;
  value: string | undefined;
  options: readonly string[];
  disabled: boolean;
  onChange: (value: string | undefined) => void;
}) {
  // A model that lists "auto" itself would otherwise get two "auto" segments
  // under one key; the leading segment already stands for it.
  const labelOf = props.optionLabel ?? ((option: string) => option);
  const items = props.exactOptions
    ? props.options.map((option) => ({ value: option, label: labelOf(option) }))
    : [
        { value: AUTO, label: labelOf(AUTO) },
        ...props.options
          .filter((option) => option !== AUTO)
          .map((option) => ({ value: option, label: labelOf(option) })),
      ];
  const active =
    props.value !== undefined && props.options.includes(props.value)
      ? props.value
      : props.exactOptions
        ? ""
        : AUTO;

  return (
    <div className="flex flex-col gap-1.5">
      <span className={FIELD_LABEL_CLASS}>{props.label}</span>
      <SegmentedControl
        disabled={props.disabled}
        items={items}
        onValueChange={(next) =>
          props.onChange(
            !props.exactOptions && next === AUTO ? undefined : next
          )
        }
        onValueReselect={props.exactOptions ? props.onChange : undefined}
        value={active}
      />
      {props.hint ? <p className={FIELD_LABEL_CLASS}>{props.hint}</p> : null}
    </div>
  );
}
