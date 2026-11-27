import { useLocale } from "../lib/i18n";
import { useState } from "react";
import { CornerDownLeft, Search } from "lucide-react";
import { Modal } from "../components/ui";

export interface StudioCommand {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

function score(label: string, query: string) {
  if (label.includes(query)) return label.indexOf(query);
  let cursor = -1;
  for (const char of query) {
    cursor = label.indexOf(char, cursor + 1);
    if (cursor === -1) return Infinity;
  }
  return cursor + 100;
}

export function Palette({
  commands,
  close,
}: {
  commands: StudioCommand[];
  close: () => void;
}) {
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const matches = commands
    .map((command) => ({
      command,
      score: score(
        (command.label + " " + (command.hint ?? "")).toLowerCase(),
        query.toLowerCase().trim(),
      ),
    }))
    .filter((entry) => Number.isFinite(entry.score))
    .sort((a, b) => a.score - b.score)
    .slice(0, 30)
    .map((entry) => entry.command);
  function execute(command: StudioCommand) {
    close();
    command.run();
  }
  return (
    <Modal
      open
      setOpen={(value) => {
        if (!value) close();
      }}
      title={t("Command palette")}
      description={t("Find a workspace action or jump to a column.")}
      className="palette"
    >
      <div className="modal-body">
        <label className="search-field palette-search">
          <Search size={17} />
          <input
            autoFocus
            aria-label={t("Search commands")}
            aria-controls="palette-results"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(0);
            }}
            placeholder={t("Type a command or column name…")}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const next = Math.max(
                  0,
                  Math.min(
                    matches.length - 1,
                    selected + (event.key === "ArrowDown" ? 1 : -1),
                  ),
                );
                setSelected(next);
                document
                  .getElementById("command-" + next)
                  ?.scrollIntoView({ block: "nearest" });
              }
              if (event.key === "Enter") {
                const command = matches[selected];
                if (command) execute(command);
              }
            }}
          />
        </label>
        <div className="palette-results" id="palette-results">
          {!matches.length && (
            <p className="empty">{t("No matching commands.")}</p>
          )}
          {matches.map((command, index) => (
            <button
              id={"command-" + index}
              key={command.id}
              className={selected === index ? "selected" : ""}
              onMouseEnter={() => setSelected(index)}
              onClick={() => execute(command)}
            >
              <span>{command.label}</span>
              <small>{command.hint}</small>
              {selected === index && <CornerDownLeft size={15} />}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
