# Прямое подключение YouTube API · 0.004

Подготовлено 3 декабря 2026. Локальный загрузчик `api.py` работает через официальные
библиотеки Google, OAuth Desktop с PKCE и loopback `127.0.0.1`, без браузерных cookies.
Обновлено 6 декабря 2026. Поддерживаются Windows и Linux. У Зеркалиуса два канала:

| Профиль CLI | Роль | Канал | ID |
|---|---|---|---|
| `mikhail` | Основной | [@MikhailNikname](https://www.youtube.com/@MikhailNikname) | `UClRqXH-ow5WtTR8WXqZwE6w` |
| `binary` | Резервный | [@BinaryDrumMachineZerkalius](https://www.youtube.com/@BinaryDrumMachineZerkalius) | `UCfSuKG2l-kwR5faL9TsStyg` |

Уточнение владельца 4 декабря: **ИИ загружает только на резервный `binary`;
основной `mikhail` владелец ведёт вручную.** Доступ `binary` на Windows подтверждён API.
Ожидающий вход `mikhail` отменён, активного токена этого профиля нет.
Команды `auth` и `upload` принимают только `--channel binary`; прямой вызов
API/авторизации/загрузки с профилем `mikhail` также блокируется.
Ошибочный выбор Google-канала не заменяет действующий токен.

Фрактальный мастер уже опубликован владельцем 1 декабря: [готовое видео](https://youtu.be/l5vXlTNBIa4).
API подтвердил public, processed / succeeded, длительность PT13M40S, MOV1180144757байт,
PNG4094×2048/5fps. Повторная отправка остановлена. Сегодняшняя попытка `MJhd2CuGgDM`
осталась незавершённой после RedirectMissingLocation на первом блоке; не удалялась.
Активная DPAPI-квитанция SHA256 ссылается на готовый ролик владельца.

v0.002 использует официальный `www.googleapis.com`: `youtube.googleapis.com` не отвечал
через текущую сеть. Штатный `build_http()` сохраняет корректную обработку HTTP308
Resume Incomplete; таймаут60с. Автотесты не запускались по правилу проекта.

## Google Cloud — один раз

В существующем проекте **Zazerkalius** (`zazerkalius`) есть старый клиент Desktop Clau.
Не менять его и не удалять его ключи.

1. В [библиотеке API](https://console.cloud.google.com/apis/library/youtube.googleapis.com?project=zazerkalius)
   включить YouTube Data API v3, если ещё не включён.
2. В [Clients](https://console.cloud.google.com/auth/clients?project=zazerkalius)
   создать **Desktop app**, имя **Zerkalius YouTube Desktop**.
   Создание постоянных credentials подтверждает владелец непосредственно перед действием.
3. Скачать OAuth JSON в Downloads. Не вставлять секреты в чат или Git.
4. Если consent screen проекта в Testing, добавить свой Google-аккаунт в test users.
   Не публиковать и не расширять существующее приложение автоматически.

## Локальная настройка

### Linux

Открой терминал графической сессии. Нужны Python 3.11 или новее, служба
Secret Service (например GNOME Keyring) и `secret-tool`. На Debian или Ubuntu
недостающие пакеты можно установить командой:

```bash
sudo apt install python3-venv libsecret-tools gnome-keyring
```

Из корня репозитория укажи путь к скачанному JSON существующего Desktop-клиента.

```bash
youtube_runtime="${XDG_DATA_HOME:-$HOME/.local/share}/Zerkalius/youtube-api-runtime"
python3 -m venv "$youtube_runtime"
"$youtube_runtime/bin/python" -m pip install -r tools/youtube/api-requirements.txt
"$youtube_runtime/bin/python" tools/youtube/api.py import-client "/путь/к/OAuth-клиенту.json"
"$youtube_runtime/bin/python" -u tools/youtube/api.py auth --channel binary --open-browser
"$youtube_runtime/bin/python" tools/youtube/api.py status --channel binary
```

Если хранилище попросит разблокировку, выполни её в диалоге рабочего стола.
В браузере выбери резервный канал и подтверди доступ. Команда `status` должна
показать `Verified channel` с ID `UCfSuKG2l-kwR5faL9TsStyg`.

### Windows

В PowerShell из корня репозитория:

```powershell
python -m venv "$env:LOCALAPPDATA\Zerkalius\youtube-api-runtime"
& "$env:LOCALAPPDATA\Zerkalius\youtube-api-runtime\Scripts\python.exe" -m pip install -r tools/youtube/api-requirements.txt
& "$env:LOCALAPPDATA\Zerkalius\youtube-api-runtime\Scripts\python.exe" tools/youtube/api.py import-client "C:\Users\Mhl\Downloads\ИМЯ_СКАЧАННОГО_JSON.json"
& "$env:LOCALAPPDATA\Zerkalius\youtube-api-runtime\Scripts\python.exe" -u tools/youtube/api.py auth --channel binary
```

Открыть выведенный URL Google в обычном браузере на том же компьютере. Параметр `--open-browser`
открывает его автоматически. Владелец выбирает резервный канал и подтверждает права.
Локальный обработчик ждёт 10 минут по умолчанию. Время можно задать через `--timeout-seconds`.
Запрашиваются `youtube.upload` (загрузка видео) и `youtube.readonly` (чтение данных канала
для проверки адресата). При другом канале загрузка блокируется. После callback команда
проверяет ID резервного канала. Его Google-аккаунт должен быть добавлен владельцем
в Test users проекта `zazerkalius`, если приложение AiLio в Testing. Основной
аккаунт для работы ИИ подключать не требуется.

```powershell
& "$env:LOCALAPPDATA\Zerkalius\youtube-api-runtime\Scripts\python.exe" tools/youtube/api.py status
```

Успех — проверенный ID канала, а не просто наличие файла токена.
`status` проверяет резервный и показывает основной как ручной, без обращения к его OAuth.
Следующие загрузки используют сохранённый токен обновления. Для внешнего приложения Google
в режиме Testing этот токен действует семь дней. Повторное подтверждение требуется,
если срок истёк или Google отозвал доступ.

## Где доступ

На Windows OAuth-клиент, токен и квитанции зашифрованы DPAPI текущего пользователя
в `%APPDATA%\Zerkalius\connections\youtube`. На Linux они хранятся в Secret Service
пользователя с атрибутом `service=zerkalius-youtube`. OAuth-клиент общий для CLI,
токен и квитанции принадлежат профилю `binary`. Новый токен сохраняется только
после сверки ID канала. Секретов в Git нет.

На каждом ПК требуется отдельная авторизация. Квитанции загрузок тоже локальны,
поэтому перед повторной отправкой ролика с другого ПК сверяй его наличие в Studio.
Скачанный JSON остаётся в исходной папке. Доступ отзывается в настройках подключений Google.

## Загрузка видео

Видимость по правилу канала — public. До запроса отправки сверяется канал. Загрузка
идёт блоками 8 MiB с повтором временных ошибок и возобновлением в рамках работающего
процесса. Между перезапусками загрузка автоматически не восстанавливается: после
неопределённого результата блокируется повтор того же SHA-256, сначала проверить Studio.
Печатаются итоговый video ID и возвращённая API видимость; обработка качества YouTube
может продолжаться после успешной отправки.

Пример для Linux. В Windows используй Python из окружения PowerShell выше.

```bash
"$youtube_runtime/bin/python" -u tools/youtube/api.py upload --channel binary \
  --file "/путь/к/новому-видео.mp4" --title title.txt --description description.txt --privacy public
```

Официальные источники:
[Desktop OAuth](https://developers.google.com/identity/protocols/oauth2/native-app),
[загрузка видео](https://developers.google.com/youtube/data/guides/uploading_a_video),
[возобновляемая загрузка](https://developers.google.com/youtube/data/guides/using_resumable_upload_protocol),
[хранилище Linux](https://manpages.debian.org/trixie/libsecret-tools/secret-tool.1.en.html).
