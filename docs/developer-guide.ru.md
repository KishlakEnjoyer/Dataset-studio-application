# Dataset Studio · гайд разработчика

Этот гайд описывает текущую версию 0.1.0. Приложение открывает CSV и TSV, показывает профиль датасета и экспортирует выбранные строки. Все команды ниже запускаются из корня репозитория, если рядом не указано другое.

## 1. Как запустить проект

Нужны Node.js 22.12 или новее, npm, uv и стабильный Rust. Для нативной сборки macOS нужны Xcode Command Line Tools, для Windows — C++ Build Tools с MSVC и WebView2, для Linux — системные библиотеки Tauri, включая WebKitGTK 4.1. Скрипты проекта установят зависимости npm и создадут изолированное окружение с Python 3.12 в `backend/.venv`. [Требования Tauri](https://v2.tauri.app/start/prerequisites/) · [Установка uv](https://docs.astral.sh/uv/getting-started/installation/)

**macOS и Linux**

```sh
node --version
npm --version
uv --version
rustc --version
cargo --version

./scripts/setup.sh
npm run dev
```

**Windows, PowerShell**

```powershell
.\scripts\setup.ps1
npm run dev
```

Команды `npm run dev` и `npm run build:desktop` используют Rust из `PATH` или из локального каталога `.tools`, если там уже установлен toolchain. Для прямого запуска `cargo check`, `cargo fmt` или `uv` из локального каталога выполни следующий блок в корне проекта. Настройки действуют в текущем окне терминала.

```sh
export CARGO_HOME="$PWD/.tools/cargo"
export RUSTUP_HOME="$PWD/.tools/rustup"
export UV_PYTHON_INSTALL_DIR="$PWD/.tools/uv-python"
export UV_CACHE_DIR="$PWD/.tools/uv-cache"
export PATH="$PWD/.tools/bin:$CARGO_HOME/bin:$PATH"

cargo --version
uv --version
```

На новом компьютере установи инструменты обычным способом и запусти setup. `.tools` и `backend/.venv` исключены из Git. Версии зависимостей восстанавливаются из lock-файлов.

### Какой режим выбрать

| Что меняешь | Команда | Как проверять |
| --- | --- | --- |
| Цвета, отступы, React, кнопки, таблицы, Plotly | `npm run dev:web` | Открой `http://127.0.0.1:1420`. Это Vite и настоящий Python API. Открой пример для проверки. |
| Системный диалог, drag-and-drop из Finder, меню, буфер обмена, сохранение CSV | `npm run dev` | Проверяй в нативном окне Tauri. |
| Только начальный экран или состояния отключённого backend | `npm run dev:frontend` | Vite без Python. Открытие датасета будет отключено. |
| Доменный код или HTTP-обработчик | `uv run --project backend --locked pytest backend/tests -q` | Запускай тесты без Vite и Tauri. |
| Сам FastAPI в терминале | Из `backend/` запусти `uv run --locked python -m dataset_studio.server` | Сервер напечатает локальный порт и токен для разработки. |

Tauri Dev и оба режима Vite используют порт 1420 для frontend. Перед переключением режима останови предыдущий через Ctrl+C. Python при обычном запуске получает отдельный свободный порт. React и CSS обычно обновляются через Vite сразу. После изменения Python останови и снова запусти выбранный режим. После изменения Rust, Tauri-конфига или нативных разрешений перезапусти нативный режим.

## 2. Карта проекта

Отображение и навигация живут в React. Файловый диалог и запуск локального процесса — в Rust. Разбор CSV, фильтрация и статистика — в Python. Если меняется результат вычисления, начни с Python. Если результат верный, а меняется только его вид, начни с React и CSS.

| Хочу поменять | Открыть | Что искать |
| --- | --- | --- |
| Верхняя строка, имя файла, закрытие датасета, боковая панель, нижний статус | [Shell.tsx](../frontend/src/app/Shell.tsx) | `titlebar`, `title-file`, `sidebar`, `statusbar` |
| Названия разделов, порядок и иконки | [navigation.ts](../frontend/src/app/navigation.ts) | Массив `navigation`. Последняя запись отведена под Settings. |
| Открытие окна импорта, переходы между экранами, горячие клавиши, уведомления | [App.tsx](../frontend/src/app/App.tsx) | `open`, `complete`, `switch (page)`, массив `commands` |
| Палитра Cmd/Ctrl+K | [Palette.tsx](../frontend/src/app/Palette.tsx) и [App.tsx](../frontend/src/app/App.tsx) | Поиск и клавиши в Palette, действия в App |
| Тёмная и светлая темы, цвет, отступы, размер панелей | [styles.css](../frontend/src/styles.css) | `:root`, `[data-theme="light"]`, `.nav-item.active`, `.settings-page` |
| Стиль всех кнопок, модалок и сообщений | [ui.tsx](../frontend/src/components/ui.tsx) и [styles.css](../frontend/src/styles.css) | `Button`, `IconButton`, `Modal`, `ErrorState` |
| Стартовая страница, файлы из истории, кнопка примера | [Welcome.tsx](../frontend/src/features/Welcome.tsx) | Историю читает `usePreferences`. Открытие файла передаётся из App. |
| Настройки импорта и предпросмотр | [ImportDialog.tsx](../frontend/src/features/ImportDialog.tsx), [csv_input.py](../backend/dataset_studio/datasets/csv_input.py) | Настройки формы, `parse_csv`, `infer`, `preview_csv` |
| Метрики и карточки Overview | [Overview.tsx](../frontend/src/features/Overview.tsx) | `useOverview`, `OverviewBody`, массив `stats` |
| Поиск, сортировка, выделение строк и экспорт | [Explorer.tsx](../frontend/src/features/Explorer.tsx), [ExplorerFilters.tsx](../frontend/src/features/ExplorerFilters.tsx), [workspace.py](../backend/dataset_studio/datasets/workspace.py) | Быстрый поиск в Explorer, форма фильтров в ExplorerFilters, `get_rows` и `export_rows` в Python |
| Сводка столбцов и панель справа | [Statistics.tsx](../frontend/src/features/Statistics.tsx) и [Inspector.tsx](../frontend/src/features/Inspector.tsx) | Колонки сводной таблицы, блоки инспектора |
| Гистограммы и категории | [Distributions.tsx](../frontend/src/features/Distributions.tsx), [charts.tsx](../frontend/src/components/charts.tsx), [profile.py](../backend/dataset_studio/analysis/profile.py) | Настройки графика, рендеринг Plotly, расчёт `distribution` |
| Data Quality и пороги | [Quality.tsx](../frontend/src/features/Quality.tsx) и [rules.py](../backend/dataset_studio/quality/rules.py) | Текст интерфейса и фильтры в React, правила в `assess` |
| Значения по умолчанию, сохранение темы и истории | [store.ts](../frontend/src/app/store.ts) и [Settings.tsx](../frontend/src/features/Settings.tsx) | `defaults`, `usePreferences`, поля формы |
| Типы API, URL и ошибки | [schemas.py](../backend/dataset_studio/schemas.py), [routes.py](../backend/dataset_studio/api/routes.py), [api.ts](../frontend/src/services/api.ts) | Pydantic-модели, обработчики FastAPI, TypeScript-клиент |
| Язык интерфейса и переводы | [messages.ts](../frontend/src/lib/messages.ts) и [i18n.ts](../frontend/src/lib/i18n.ts) | Строки интерфейса идут через `useLocale().t`, формат чисел и дат зависит от языка. Настройка хранится в Zustand. |
| Родные диалоги, меню, запуск Python | [desktop.ts](../frontend/src/services/desktop.ts), [main.rs](../src-tauri/src/main.rs), [backend.rs](../src-tauri/src/backend.rs) | JS-обёртки, Tauri-команды, `ApiRequest` и управление дочерним процессом |
| Заголовок окна, минимальные размеры и иконки | [tauri.conf.json](../src-tauri/tauri.conf.json), `src-tauri/icons/` | `app.windows[0]`, `productName` и `bundle.icon` |
| Данные для кнопки Open example dataset | [retail_orders.csv](../backend/dataset_studio/examples/retail_orders.csv) | Один встроенный пример. Если меняешь данные, проверь ожидаемые числа в автотестах и smoke test. |

### Где хранить состояние

- `useState` — состояние конкретного экрана, например открытый диалог, выбранный столбец графика или черновик фильтра.
- `useWorkspace` — навигация и выбранная колонка инспектора. Этим состоянием пользуются разные экраны.
- `usePreferences` — пользовательские настройки, которые должны остаться после перезапуска. Zustand сохраняет их под ключом `dataset-studio-preferences`.
- TanStack Query — данные с backend и состояния запросов. Задавай ключ с `dataset.id` и параметрами, влияющими на ответ. Пример ключа для распределения — ID датасета, номер столбца, количество интервалов и число категорий.
- `Workspace` и `ActiveDataset` в Python — текущий DataFrame, его метаданные и кэши. У каждого успешно импортированного файла новый UUID. При ошибке импорта предыдущий датасет остаётся доступным.

### Как проходит запрос

```mermaid
flowchart LR
    UI["Кнопка или экран React"] --> API["services/api.ts"]
    API -->|десктоп| IPC["Tauri IPC · backend.rs"]
    API -->|браузер разработки| Vite["Vite proxy"]
    IPC --> HTTP["FastAPI · api/routes.py"]
    Vite --> HTTP
    HTTP --> Domain["Workspace и аналитика Python"]
    Domain --> Data["Активный Pandas DataFrame"]
```

В десктопной версии Rust запускает Python, проверяет `/health` и подставляет токен при обращении к HTTP API через loopback. В режиме `dev:web` токен подставляет прокси. Компоненты React вызывают функции из `services/api.ts`. Пути к файлам, выбор места сохранения и другие операции ОС идут через `services/desktop.ts` и команды Tauri. [Архитектура проекта](../ARCHITECTURE.md)

## 3. Как менять внешний вид и добавлять кнопки

### Изменить цвета, расстояния и текст

1. Открой `styles.css`. Тема использует семантические переменные `--background`, `--surface`, `--border`, `--foreground`, `--muted` и `--accent`. Поменяй их в корневом блоке и проверь вариант `[data-theme="light"]`. Синие и бирюзовые акценты имеют отдельные переопределения.
2. Если меняешь только активную строку меню, редактируй `.nav-item.active`. Глобальная смена `--accent` отразится также на кнопках, графиках и иконках.
3. Если меняешь заголовок, найди строку через `rg -n 'текст кнопки' frontend/src`. Тексты экранов и действий сейчас находятся в TSX.
4. Для отступов отдельного компонента добавь узкий CSS-селектор или класс, например `.explorer-reset`. Для общей кнопки используй существующий `Button` из `components/ui.tsx` с вариантом `primary`, `secondary` или `ghost`.
5. Проверь тёмную и светлую темы, узкое окно, Tab, отключённое состояние и отображение длинного имени файла.

### Пример A. Кнопка сброса поиска в Data Explorer

В `Explorer.tsx` найди `const [search, setSearch]` и блок `div className="grid-tools"`. Вставь следующий фрагмент после поля `Search rows`. `Button` уже импортирован. Обработчик использует существующий `setSearch`. Действующий debounce применит пустой поиск и вернёт таблицу на первую страницу.

```tsx
<Button
  variant="ghost"
  disabled={!search}
  onClick={() => setSearch("")}
>
  Clear Search
</Button>
```

Проверка. Открой встроенный пример, перейди в Data Explorer, набери `ORD-1042`, дождись одной строки и нажми Clear Search. Без дополнительных фильтров таблица снова покажет 248 строк. Фильтры столбцов, которые были выбраны до сброса поиска, продолжают действовать.

### Пример B. Кнопка, которая открывает уже существующий экран

В `Overview.tsx` внутри компонента `Overview` уже есть `go` из `useWorkspace`. Например, добавь рядом с Explore Data кнопку перехода в Data Quality. Свойство `action` у `PageHeading` принимает один React-узел. Оберни обе кнопки в один контейнер.

```tsx
action={
  <div className="flex flex-wrap gap-2">
    <Button onClick={() => go("explorer")}>
      <Table2 size={16} />
      Explore Data
      <ArrowRight size={13} />
    </Button>
    <Button variant="ghost" onClick={() => go("quality")}>Data Quality</Button>
  </div>
}
```

Если добавляешь то же действие в Cmd/Ctrl+K, оно уже появится через массив `navigation`, из которого App строит команды переходов. Для отдельного действия, например «Open example dataset», найди соответствующую запись в `commands` и используй тот же обработчик.

### Пример C. Новая кнопка с собственным API

Ниже учебный пример «Count Complete Rows». Он возвращает число строк без пропущенных ячеек. Дубликаты считаются отдельно, как обычные строки. Бесконечные значения считаются заполненными по текущей семантике Pandas. Весь DataFrame остаётся в Python.

**1. Добавь модель ответа в `schemas.py`.**

```python
class CompleteRows(BaseModel):
    complete_rows: int
    total_rows: int
```

**2. Добавь вычисление в `analysis/profile.py`.** Pandas уже импортирован как `pd`.

```python
def count_complete_rows(frame: pd.DataFrame) -> int:
    return int(frame.notna().all(axis=1).sum())
```

**3. Подключи путь в `api/routes.py`.** Импортируй `count_complete_rows` из `dataset_studio.analysis.profile`. Добавь `CompleteRows` в импорт из `dataset_studio.schemas`. Внутри функции `routes(...)` рядом с обработчиком Overview вставь этот маршрут. Префикс `/api/v1` уже добавляет `main.py`.

```python
    @router.get("/datasets/{dataset_id}/complete-rows")
    def dataset_complete_rows(dataset_id: UUID) -> CompleteRows:
        entry = workspace.get(str(dataset_id))
        return CompleteRows(
            complete_rows=count_complete_rows(entry.frame),
            total_rows=entry.info.row_count,
        )
```

**4. Разреши конкретную операцию в `src-tauri/src/backend.rs`.** В `enum ApiRequest` добавь вариант рядом с `Overview`. В `match self` функции `route` добавь соответствующее плечо.

```rust
// В enum ApiRequest
CompleteRows { id: Uuid },

// В match self функции route
Self::CompleteRows { id } => (
    Method::GET,
    format!("datasets/{id}/complete-rows"),
    None,
),
```

Serde преобразует `CompleteRows` в `complete_rows`. Для этого запроса хватает существующей команды `backend_request`. `capabilities/main.json` менять не требуется.

**5. Перегенерируй типы и добавь метод в `services/api.ts`.**

```sh
npm run schema
```

В `NativeRequest` замени ветку `close | overview` на следующую. Затем добавь метод рядом с `overview` в объекте `api`.

```ts
// В объединении NativeRequest
| { operation: "close" | "overview" | "complete_rows"; id: string }

// В объекте api
completeRows: (id: string) =>
  request<Models["CompleteRows"]>(
    { operation: "complete_rows", id },
    base(id) + "/complete-rows",
  ),
```

Оставь `generated.ts` результатом генератора. Источник модели — Pydantic, а `api.ts` задаёт транспорт и метод, которым пользуется экран.

**6. Добавь кнопку в `Overview.tsx`.** Компонент ниже можно положить в конец файла. Внутри JSX компонента `Overview` размести `<CompleteRowsButton dataset={dataset} />` сразу после блока `dataset-strip`. Все импорты уже есть в Overview. Запрос с `enabled: false` выполняется только после нажатия.

```tsx
function CompleteRowsButton({ dataset }: { dataset: Dataset }) {
  const query = useQuery({
    queryKey: [dataset.id, "complete-rows"],
    queryFn: () => api.completeRows(dataset.id),
    enabled: false,
  });

  return (
    <Panel title="Row completeness">
      <div className="chart-controls">
        <Button disabled={query.isFetching} onClick={() => void query.refetch()}>
          {query.isFetching ? "Counting…" : "Count Complete Rows"}
        </Button>
        {query.data && (
          <span role="status">
            {count(query.data.complete_rows)} of {count(query.data.total_rows)}
          </span>
        )}
      </div>
      {query.isError && <ErrorState message={errorMessage(query.error)} />}
    </Panel>
  );
}
```

**7. Проверь поведение.** Для CSV ниже ожидай `1 of 2`. Проверь также CSV только с заголовком, где результат должен быть `0 of 0`. Добавь тест API рядом с существующими тестами в `backend/tests/test_workspace.py`. Открой CSV в `dev:web` и нажми кнопку. Затем повтори в `npm run dev` для проверки Tauri-моста. Браузер проверяет путь через Vite, поэтому одного браузерного сценария для нового нативного маршрута мало.

```csv
city,amount
Oslo,1
Milan,
```

### Добавить целый раздел

1. Создай экран в `frontend/src/features/`, ориентируясь на `Quality.tsx` или `Statistics.tsx`. Данные лучше передать через пропс `dataset: Dataset`. Для заголовка используй `PageHeading`.
2. Добавь строковый ID в `Page` в `store.ts`. Внеси ID, подпись и иконку в `navigation.ts` перед Settings.
3. В `App.tsx` добавь импорт экрана. Для тяжёлых экранов используй существующую схему `lazy(...)` и `Suspense`. Добавь ветку `switch (page)`. Если экран связан с конкретным датасетом, передавай `key={dataset.id}`, как другим экранам.
4. Проверь, что раздел появляется в меню и палитре, отключается без датасета и устойчив к пустому результату, ошибке API и смене файла.
5. Если экран должен работать без датасета, проверь условие отключения в `Shell.tsx` и список команд в `App.tsx`. Ориентир для этого варианта — Settings.

### Добавить настройку или правило качества

- Для настройки добавь поле в `Preferences` и значение в `defaults` в `store.ts`, управляющий элемент в `Settings.tsx` и чтение значения там, где оно влияет на результат. Приложение объединяет сохранённые настройки с defaults, поэтому старый профиль получит новое значение по умолчанию. При смене формата старого поля нужна миграция сохранённых данных. Если параметр влияет на ответ API, добавь его в ключ TanStack Query.
- Для правила анализа начни с `quality/rules.py`. `assess` возвращает `Issue` с ID, кодом правила, сообщением и признаком `potential`. Добавь отображаемое название в `Quality.tsx`. Для изменения порога пропусков синхронизируй существующую подсказку на экране Settings. Проверь метрику на значениях ниже порога, ровно на пороге и выше него.
- Для нового параметра импорта начни с `ImportOptions` в `schemas.py`, затем обнови форму и парсер. Формы предпросмотра и импорта должны передавать одинаковые настройки. Прогони один и тот же тестовый файл обоими путями и проверь итоговый тип столбца.

## 4. Как компилировать и собирать установщик

```sh
# Собрать React и TypeScript в frontend/dist/
npm run build

# Проверить компиляцию Rust
cargo check --manifest-path src-tauri/Cargo.toml --locked

# Собрать release-бинарник Tauri вместе с Python sidecar без установщика
npm run build:desktop -- --no-bundle

# На macOS получить .app и .dmg
npm run build:desktop -- --bundles app,dmg
```

| Платформа сборки | Команда для установщика | Каталоги в `src-tauri/target/release/bundle/` |
| --- | --- | --- |
| macOS arm64 или Intel | `npm run build:desktop -- --bundles app,dmg` | `macos/` и `dmg/` |
| Windows x64 | `npm run build:desktop -- --bundles msi,nsis` | `msi/` и `nsis/` |
| Linux x64 | `npm run build:desktop -- --bundles appimage,deb` | `appimage/` и `deb/` |

`build:desktop` применяет `src-tauri/tauri.bundle.json`. Перед компиляцией Tauri скрипт `scripts/package-backend.mjs` запускает PyInstaller из `backend/.venv`. PyInstaller включает Python, библиотеки и встроенный CSV в отдельный бинарник. Затем Vite собирает frontend, а Tauri упаковывает его вместе с бинарником Python. Папка `src-tauri/binaries/` — промежуточная. При запуске готового пакета Python уже входит в поставку.

Собирай на машине с нужной платформой и архитектурой. Для Windows x64 используй Windows x64. Для Intel Mac используй runner с Intel. Локальная проверка пройдена для `.app` и `.dmg` на Apple Silicon. Windows x64, Intel Mac и Linux входят в матрицу GitHub Actions и требуют отдельной проверки. [Сборка пакетов](packaging.md) · [Workflow сборки](../.github/workflows/release.yml) · [Документация Tauri о sidecar](https://v2.tauri.app/develop/sidecar/)

На Apple Silicon готовый DMG можно проверить по его ожидаемому пути.

```sh
hdiutil verify "src-tauri/target/release/bundle/dmg/Dataset Studio_0.1.0_aarch64.dmg"
```

Для проверки именно упакованного Python можно запустить проектный smoke test.

```sh
uv run --project backend --locked python scripts/smoke-sidecar.py \
  "src-tauri/binaries/dataset-studio-backend-aarch64-apple-darwin"
```

После сборки проверь открытие приложения, загрузку встроенного CSV, импорт локального файла через диалог и экспорт выбранной строки. `cargo check` проверяет Rust, а `npm run build` собирает frontend. Нативный диалог и размещение sidecar проверяются запуском Tauri или итогового пакета.

## 5. Как оптимизировать

Начни с конкретной задержки. Зафиксируй датасет, число строк и столбцов, действие и время до изменения. Затем запусти тот же сценарий после изменения. Масштабируй тест отдельно по числу строк и по ширине таблицы. Обычный узкий набор не показывает затрат широкого CSV с большим количеством текста.

```sh
cd backend
uv run --locked python -m dataset_studio.benchmark --rows 50000 --repeats 5
```

Бенчмарк строит один и тот же синтетический CSV из четырёх столбцов и печатает медианы для импорта, Overview, поиска с сортировкой и гистограммы. На этой машине один контрольный прогон дал около 125 мс на импорт 50 000 строк, 5 мс на Overview, 23 мс на поиск с сортировкой и 1 мс на гистограмму. Это измерение Python-операций на конкретной таблице. Оно не включает чтение через нативный диалог, IPC, отрисовку или холодный запуск приложения.

| Что тормозит | Что измерить | Что менять первым |
| --- | --- | --- |
| Открытие CSV | Время `parse_csv` и `infer`, память процесса до и после загрузки | `datasets/csv_input.py` и `Workspace.load`. Проверь разделители, кодировки, длинные значения и долю текстовых столбцов. Ограничения на размер файла, строки, столбцы и ячейки меняй только вместе с измерением пикового потребления памяти. |
| Поиск и переход по страницам | Время `get_rows` с одинаковыми фильтрами на разных страницах | `datasets/workspace.py`. Сейчас поиск проходит по столбцам, а перед выдачей страницы сортируется отфильтрованный набор. Если профилирование подтверждает повторную работу, добавь ограниченный кэш индексов по ID датасета и параметрам фильтров, поиска и сортировки. |
| Прокрутка таблицы | Длительность длинных кадров и объём ответа на страницу | `Explorer.tsx`, серверные `offset` и `limit`, `useVirtualizer`. Сохраняй пагинацию и виртуализацию. Если ответ дорогой, сравни размеры страницы и полезную нагрузку при скрытых столбцах. |
| Overview или Inspector | Отдельно первый и повторный запрос к одному датасету | `ActiveDataset.inspect`, `get_column_detail` и `analysis/profile.py`. Используй уже закэшированную сводку там, где она подходит. Вычисление, нужное одному столбцу, запускай по запросу к этому столбцу. |
| График | Время ответа `distribution`, размер ответа и время отрисовки | `profile.py` отдаёт интервалы и частоты, `charts.tsx` загружает Plotly лениво. Передавай агрегаты. Для будущих scatter plots введи измеряемый лимит точек и обозначь выборку в UI. |
| Долгий холодный запуск | Время от старта до `Backend online` отдельно от первого открытия графика | `src-tauri/src/backend.rs`, лог `event=backend_ready` и `scripts/package-backend.mjs`. Проверь время распаковки sidecar, импорта библиотек и вывода первой страницы. |
| Большой размер сборки | Размеры файлов в `frontend/dist/assets/` отдельно от размера DMG | `npm run build` показывает размеры чанков. В текущей сборке Plotly занимает около 1,16 МБ до сжатия и загружается отдельным чанком при открытии интерактивного графика. Размер sidecar измеряй отдельно, он содержит Python и численные библиотеки. |

В браузере используй вкладки Network и Performance, а при необходимости React Profiler. Сначала определи, где задержка возникает — на сервере, при передаче или при рендеринге. Для изменений кэша отдельно проверь корректность после импорта нового файла, закрытия датасета и изменения параметров. Для миграции CSV-парсера подойдут тесты на пропуски, ведущие нули, дубликаты имён и кавычки в многострочных значениях.

## 6. Проверки и типичные проблемы

```sh
# Python
uv run --project backend --locked pytest backend/tests
uv run --project backend --locked ruff check backend scripts
uv run --project backend --locked ruff format --check backend scripts

# TypeScript, React и браузер
npm run check:types
npm run lint
npm test
npx playwright install chromium
npm run test:e2e

# Rust
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo check --manifest-path src-tauri/Cargo.toml --locked
```

| Симптом | Где смотреть |
| --- | --- |
| `Backend offline` в браузере | Для работы с данными запускай `npm run dev:web`. Чистый Vite не запускает API. |
| `Port 1420 is already in use` | Останови предыдущий режим Vite или Tauri Dev. Playwright также запускает свой сервер на 1420. |
| `Cargo and rustc are required` | Проверь `cargo --version` и `rustc --version`. Установи Rust через rustup и открой новый терминал, если системный и локальный toolchain отсутствуют. |
| После изменения Python результат прежний | Перезапусти dev-процесс, переоткрой файл и проверь, не показывает ли React результат из кэша по тому же ID. |
| Тип ответа изменился, TypeScript ругается | Проверь Pydantic-модель и аннотацию обработчика. Выполни `npm run schema` и `npm run check:types`. |
| В браузере новая кнопка работает, в приложении падает | Сверь `NativeRequest` с `ApiRequest`, имена операций и путь в `ApiRequest::route`. Для нативного диалога проверь `desktop.ts` и разрешение в `capabilities/main.json`. |
| PyInstaller или sidecar не найден | Повтори setup, проверь `backend/.venv` и используй `npm run build:desktop` из корня. Этот скрипт сам создаёт sidecar. |
| Тест с примером сломался после правки CSV | Проверь ожидаемые строки, дубликаты и имена столбцов в Pytest, Playwright и `scripts/smoke-sidecar.py`. |

Для изменений действия полезно добавить ровно ту проверку, которая замечает регрессию. Чистый расчёт можно проверить Pytest. Поведение React-компонента — Vitest. Путь «нажал кнопку → сервер обработал CSV → пользователь получил ответ» — Playwright.

## 7. Git и зависимости

[.gitignore](../.gitignore) уже исключает `.tools/`, `.venv/`, `node_modules/`, кэши Python, сборку Vite, результаты Playwright, `src-tauri/target/`, промежуточные sidecar, `build/` и `.env`. Команда ниже покажет правило, по которому игнорируется каждый из этих файлов.

```sh
git check-ignore -v backend/.venv/pyvenv.cfg frontend/dist/index.html src-tauri/target/release/dataset-studio .env
git status --short
```

В коммит входят исходники, тесты, документация, `package-lock.json`, `backend/uv.lock`, `src-tauri/Cargo.lock` и перегенерированный `frontend/src/services/generated.ts`. Встроенный `retail_orders.csv` — часть исходников. Личные CSV держи вне репозитория или исключай локально через `.git/info/exclude`.

- React-зависимости добавляй в workspace. Например, `npm install --workspace frontend имя-пакета` обновит `frontend/package.json` и корневой lock-файл. Инструменты всего репозитория описаны в корневом `package.json`.
- Python-зависимости добавляй командой `uv add --project backend имя-пакета`. Она синхронизирует `pyproject.toml` и `uv.lock`. Для инструментов разработки используй `--dev`. После добавления runtime-библиотеки проверь упаковку, особенно если у неё есть нативные расширения или динамические импорты.
- Rust-зависимости живут в `src-tauri/Cargo.toml`. После изменения выполни `cargo check --manifest-path src-tauri/Cargo.toml`, чтобы Cargo обновил lock-файл. Проверь его diff, затем повтори команду с `--locked`. Для плагина Tauri отдельно посмотри, нужны ли ему новые capabilities.
- Смотри изменения перед коммитом. У новой функции обычно меняется несколько понятных файлов. Если неожиданно появились результаты сборки или пользовательские данные, проверь их происхождение через `git status --short` и `git check-ignore -v путь`.
