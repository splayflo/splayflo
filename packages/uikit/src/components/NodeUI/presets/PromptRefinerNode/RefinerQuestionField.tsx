import * as React from "react";
import { Badge } from "../../../Badge";
import { Checkbox } from "../../../Checkbox";
import { Input } from "../../../Input";
import { Label } from "../../../Label";
import { RadioGroup, RadioGroupItem } from "../../../RadioGroup";
import { Textarea } from "../../../Textarea";
import type {
  RefinerDraftAnswer,
  RefinerOption,
  RefinerQuestion,
} from "./PromptRefinerNode.types";

const OTHER_VALUE = "__other__";

export type RefinerQuestionFieldProps = {
  question: RefinerQuestion;
  draft: RefinerDraftAnswer;
  onChange: (draft: RefinerDraftAnswer) => void;
  disabled?: boolean;
};

function OptionLabel({
  htmlFor,
  option,
}: {
  htmlFor: string;
  option: RefinerOption;
}) {
  return (
    <Label className="min-w-0 flex-1 cursor-pointer text-xs" htmlFor={htmlFor}>
      {option.label}
      {option.description ? (
        <span className="block text-meta text-muted-foreground">
          {option.description}
        </span>
      ) : null}
    </Label>
  );
}

function OtherTextInput({
  disabled,
  onTextChange,
  text,
}: {
  disabled?: boolean;
  onTextChange: (text: string) => void;
  text: string;
}) {
  return (
    <Input
      className="nodrag ml-6 h-7 text-xs"
      disabled={disabled}
      onChange={(event) => onTextChange(event.target.value)}
      placeholder="Your answer…"
      value={text}
    />
  );
}

export function RefinerQuestionField({
  question,
  draft,
  onChange,
  disabled,
}: RefinerQuestionFieldProps) {
  const fieldId = React.useId();
  const options = question.options ?? [];

  if (question.kind === "text") {
    return (
      <div className="flex flex-col gap-1.5" data-slot="refiner-question">
        <p className="font-medium text-xs leading-snug">{question.prompt}</p>
        <Textarea
          className="nodrag nowheel min-h-12 font-sans text-xs"
          disabled={disabled}
          onChange={(event) => onChange({ ...draft, text: event.target.value })}
          placeholder={question.placeholder}
          value={draft.text}
        />
      </div>
    );
  }

  if (question.kind === "radio") {
    const value = draft.otherSelected
      ? OTHER_VALUE
      : (draft.optionIds[0] ?? "");
    return (
      <div className="flex flex-col gap-1.5" data-slot="refiner-question">
        <p className="font-medium text-xs leading-snug">{question.prompt}</p>
        <RadioGroup
          className="nodrag gap-1.5"
          disabled={disabled}
          onValueChange={(next) =>
            onChange(
              next === OTHER_VALUE
                ? { ...draft, optionIds: [], otherSelected: true }
                : { ...draft, optionIds: [next], otherSelected: false }
            )
          }
          value={value}
        >
          {options.map((option) => (
            <div className="flex items-center gap-2" key={option.id}>
              <RadioGroupItem
                id={`${fieldId}-${option.id}`}
                value={option.id}
              />
              <OptionLabel
                htmlFor={`${fieldId}-${option.id}`}
                option={option}
              />
            </div>
          ))}
          {question.allowOther ? (
            <div className="flex items-center gap-2">
              <RadioGroupItem id={`${fieldId}-other`} value={OTHER_VALUE} />
              <Label
                className="cursor-pointer text-xs"
                htmlFor={`${fieldId}-other`}
              >
                Other…
              </Label>
            </div>
          ) : null}
        </RadioGroup>
        {question.allowOther && draft.otherSelected ? (
          <OtherTextInput
            disabled={disabled}
            onTextChange={(text) => onChange({ ...draft, text })}
            text={draft.text}
          />
        ) : null}
      </div>
    );
  }

  if (question.kind === "checkbox") {
    return (
      <div className="flex flex-col gap-1.5" data-slot="refiner-question">
        <p className="font-medium text-xs leading-snug">{question.prompt}</p>
        <div className="nodrag flex flex-col gap-1.5">
          {options.map((option) => (
            <div className="flex items-center gap-2" key={option.id}>
              <Checkbox
                checked={draft.optionIds.includes(option.id)}
                disabled={disabled}
                id={`${fieldId}-${option.id}`}
                onCheckedChange={(checked) =>
                  onChange({
                    ...draft,
                    optionIds:
                      checked === true
                        ? [...draft.optionIds, option.id]
                        : draft.optionIds.filter((id) => id !== option.id),
                  })
                }
              />
              <OptionLabel
                htmlFor={`${fieldId}-${option.id}`}
                option={option}
              />
            </div>
          ))}
          {question.allowOther ? (
            <div className="flex items-center gap-2">
              <Checkbox
                checked={draft.otherSelected}
                disabled={disabled}
                id={`${fieldId}-other`}
                onCheckedChange={(checked) =>
                  onChange({ ...draft, otherSelected: checked === true })
                }
              />
              <Label
                className="cursor-pointer text-xs"
                htmlFor={`${fieldId}-other`}
              >
                Other…
              </Label>
            </div>
          ) : null}
          {question.allowOther && draft.otherSelected ? (
            <OtherTextInput
              disabled={disabled}
              onTextChange={(text) => onChange({ ...draft, text })}
              text={draft.text}
            />
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5" data-slot="refiner-question">
      <p className="font-medium text-xs leading-snug">{question.prompt}</p>
      <Badge colorScheme="warning" size="sm" variant="subtle">
        {`Unsupported question type "${String(question.kind)}"`}
      </Badge>
    </div>
  );
}
