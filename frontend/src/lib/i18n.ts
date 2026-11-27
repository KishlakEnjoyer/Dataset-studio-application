import { usePreferences } from "../app/store";
import { APIError, errorMessage as originalError } from "../services/api";
import type { Models } from "../services/api";
import { createFormats } from "./format";
import { russian } from "./messages";
import type { Language, Message } from "./messages";

type Variables = Record<string, string | number>;

function createLocale(language: Language) {
  const formats = createFormats(language);
  function t(message: Message, variables?: Variables): string {
    const text = language === "ru" ? russian[message] : message;
    return variables
      ? text.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
          Object.hasOwn(variables, key) ? String(variables[key]) : placeholder,
        )
      : text;
  }

  function errorMessage(error: unknown) {
    const message = originalError(error);
    if (language === "en") return message;
    if (message.startsWith("Could not start Python:"))
      return t("Could not start the local backend.");
    if (error instanceof APIError && error.code) {
      const line = error.details?.line;
      const expected = error.details?.expected;
      const actual = error.details?.actual;
      if (
        error.code === "CSV_ROW_WIDTH" &&
        typeof line === "number" &&
        typeof expected === "number" &&
        typeof actual === "number"
      ) {
        return (
          "Строка " +
          formats.count(line) +
          ": полей " +
          formats.count(actual) +
          ", ожидалось " +
          formats.count(expected) +
          "."
        );
      }
      if (error.code === "INVALID_CSV" && typeof line === "number") {
        return "Ошибка CSV в строке " + formats.count(line) + ".";
      }
      const translated = apiErrors[error.code];
      if (Object.hasOwn(apiErrors, error.code) && translated) return translated;
    }
    if (Object.hasOwn(russian, message)) return t(message as Message);
    return Object.hasOwn(nativeErrors, message)
      ? (nativeErrors[message] ?? message)
      : message;
  }

  function issueText(issue: Models["Issue"], percent?: number | null) {
    if (language === "en") return issue;
    if (issue.rule === "duplicate_rows") {
      return {
        message:
          "Повторных строк после первого вхождения: " +
          formats.count(issue.count) +
          ".",
        recommendation: "Проверьте, ожидаются ли повторные наблюдения.",
      };
    }
    if (issue.rule === "missing_values") {
      return {
        message:
          percent == null
            ? "Пропущенных значений: " + formats.count(issue.count) + "."
            : "Доля пропущенных значений: " + formats.pct(percent) + ".",
        recommendation: "Проверьте, как собирались данные для этого столбца.",
      };
    }
    return Object.hasOwn(qualityText, issue.rule)
      ? (qualityText[issue.rule] ?? issue)
      : issue;
  }
  return { ...formats, language, t, errorMessage, issueText };
}

const apiErrors: Record<string, string> = {
  UNAUTHORIZED: "Для доступа к сервису требуется активный локальный сеанс.",
  INVALID_REQUEST: "Проверьте параметры запроса.",
  HTTP_ERROR: "Локальный сервис не смог выполнить запрос.",
  INTERNAL_ERROR: "В локальном сервисе произошла ошибка.",
  ROUTE_NOT_FOUND: "Этот запрос недоступен.",
  INVALID_PATH: "Выберите обычный локальный файл.",
  FILE_TOO_LARGE: "Размер файла для импорта ограничен 32 МиБ.",
  UNSUPPORTED_FORMAT: "Выберите файл CSV или TSV.",
  FILE_NOT_FOUND: "Возможно, файл перемещён или удалён.",
  FILE_UNREADABLE: "Не удалось прочитать выбранный файл.",
  EMPTY_FILE: "В файле нет записей с выбранными параметрами.",
  INVALID_ENCODING: "Не удалось прочитать текст. Выберите другую кодировку.",
  TOO_MANY_COLUMNS: "Размер таблицы ограничен 200 столбцами.",
  INVALID_HEADER: "Имена столбцов должны содержать от 1 до 512 символов.",
  DUPLICATE_COLUMNS: "Имена столбцов должны быть уникальными.",
  CSV_ROW_WIDTH: "В строке CSV неверное число полей.",
  INVALID_CSV: "Файл содержит некорректные записи CSV.",
  DATASET_LIMIT: "Превышено ограничение на число строк или ячеек.",
  FIELD_TOO_LONG: "Длина значения ограничена 32 768 символами.",
  COLUMN_NOT_FOUND: "Столбец не найден.",
  MEMORY_LIMIT: "Загруженный датасет превышает 192 МиБ.",
  DATASET_NOT_FOUND: "Этот датасет уже закрыт.",
  INVALID_FILTER: "Проверьте тип столбца и границы диапазона.",
  ROW_NOT_FOUND: "Одна или несколько строк не найдены.",
  INVALID_SELECTION: "Выбранные строки и столбцы должны быть уникальными.",
  EXPORT_LIMIT: "Слишком много данных для одного экспорта.",
};

const nativeErrors: Record<string, string> = {
  "Could not create a local session token.":
    "Не удалось создать ключ локального сеанса.",
  "Could not read the backend startup signal.":
    "Не удалось получить сигнал о запуске сервиса.",
  "Could not initialize the local API client.":
    "Не удалось подключить клиент локального API.",
  "Could not locate the desktop binary.":
    "Не удалось найти исполняемый файл приложения.",
  "The local backend could not be reached.":
    "Не удалось связаться с локальным сервисом.",
  "The local backend returned an invalid response.":
    "Локальный сервис вернул некорректный ответ.",
  "The backend did not announce its local port.":
    "Сервис не сообщил номер локального порта.",
  "The local backend did not pass its health check.":
    "Локальный сервис не прошёл проверку доступности.",
  "The backend exited. Restart Dataset Studio.":
    "Сервис завершил работу. Перезапустите Dataset Studio.",
  "The backend is still starting.": "Сервис ещё запускается.",
  "The local backend request stopped unexpectedly.":
    "Запрос к локальному сервису неожиданно прервался.",
  "The CSV export is too large.": "CSV слишком велик для экспорта.",
  "The proposed CSV file name is invalid.": "Предложено недопустимое имя CSV.",
  "Choose a local CSV file.": "Выберите локальный CSV.",
  "Choose an absolute CSV path.": "Укажите полный путь к CSV.",
  "This file already exists. Choose a new name.":
    "Файл уже существует. Укажите другое имя.",
  "Could not create the selected CSV file.":
    "Не удалось создать выбранный CSV.",
  "The CSV could not be written completely.":
    "Не удалось записать CSV целиком.",
  "The CSV export stopped unexpectedly.": "Экспорт CSV неожиданно прервался.",
};

const qualityText: Record<string, { message: string; recommendation: string }> =
  {
    empty_dataset: {
      message: "В датасете есть только заголовки.",
      recommendation: "Проверьте исходный файл.",
    },
    empty_column: {
      message: "В столбце нет заполненных значений.",
      recommendation: "Проверьте источник данных для этого столбца.",
    },
    constant_column: {
      message: "Среди заполненных ячеек есть только одно уникальное значение.",
      recommendation: "Оцените, полезен ли этот столбец для анализа.",
    },
    infinite_values: {
      message: "В столбце есть бесконечные числовые значения.",
      recommendation: "Проверьте, как были получены эти значения.",
    },
    possible_id: {
      message: "Не менее 95% заполненных значений различаются.",
      recommendation: "Проверьте, является ли этот столбец идентификатором.",
    },
  };

const locales = { en: createLocale("en"), ru: createLocale("ru") };
export type Locale = (typeof locales)[Language];

export function useLocale() {
  return usePreferences(
    (state) => locales[state.preferences.language] ?? locales.en,
  );
}
