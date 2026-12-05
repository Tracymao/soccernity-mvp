// CH-H41: the text box revealed under a guardian-relationship select when
// "Other" is chosen. It is only mounted while "Other" is selected, so choosing
// another option removes it, and its value (held by the parent) is cleared
// there. Keyboard focus moves into it when it appears. The surrounding form
// supplies its own field, label, input and hint classes, so the box looks like
// the rest of that form; the only styling added here is a short fade-in
// (RelationshipOtherField.css), which is switched off for reduced motion.
import { useEffect, useRef } from "react";
import { RELATIONSHIP_OTHER_HELPER, RELATIONSHIP_OTHER_LABEL, RELATIONSHIP_OTHER_MAX_LENGTH } from "./guardianRelationshipOther";
import "./RelationshipOtherField.css";

interface RelationshipOtherFieldProps {
  id: string;
  value: string;
  // eslint-disable-next-line no-unused-vars -- named param in a function-type signature.
  onChange: (value: string) => void;
  invalid: boolean;
  disabled?: boolean;
  classes: { group: string; label: string; input: string; hint: string };
}

export default function RelationshipOtherField({
  id,
  value,
  onChange,
  invalid,
  disabled,
  classes,
}: RelationshipOtherFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  // Runs once, when the box is mounted (i.e. when "Other" is chosen).
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className={`${classes.group} relationship-other`}>
      <label className={classes.label} htmlFor={id}>
        {RELATIONSHIP_OTHER_LABEL}
      </label>
      <input
        ref={inputRef}
        id={id}
        className={classes.input}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={RELATIONSHIP_OTHER_MAX_LENGTH}
        autoComplete="off"
        required
        aria-required="true"
        aria-invalid={invalid ? true : undefined}
        aria-describedby={`${id}-hint`}
        disabled={disabled}
      />
      <p className={classes.hint} id={`${id}-hint`}>
        {RELATIONSHIP_OTHER_HELPER}
      </p>
    </div>
  );
}
