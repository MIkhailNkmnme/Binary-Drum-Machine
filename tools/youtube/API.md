# Прямое подключение YouTube API · 0.005

Подготовлено 3 декабря 2026. Локальный загрузчик `api.py` работает через официальные
библиотеки Google, OAuth Desktop с PKCE и loopback `127.0.0.1`, без браузерных cookies.
Обновлено 11 декабря 2026. Поддерживаются Windows и Linux. У Зеркалиуса два канала:

| Профиль CLI | Роль | Канал | ID |
|---|---|---|---|
| `mikhail` | Основной | [@MikhailNikname](https://www.youtube.com/@MikhailNikname) | `UClRqXH-ow5WtTR8WXqZwE6w` |
| `binary` | Резервный | [@BinaryDrumMachineZerkalius](https://www.youtube.com/@BinaryDrumMachineZerkalius) | `UCfSuKG2l-kwR5faL9TsStyg` |

11 декабря владелец поручил подключить OAuth для основного канала. Команды
`auth` и `status` поддерживают оба профиля. Перед сохранением активного токена
CLI сверяет ID выбранного канала с таблицей. Основной канал ведёт владелец вручную.
Для автоматической загрузки действует `upload --channel binary`.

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

Для входа в основной канал один раз укажите точный путь к скачанному Desktop JSON.
Этот вариант использует указанный клиент для входа в выбранный профиль.

```powershell
& "$env:LOCALAPPDATA\Zerkalius\youtube-api-runtime\Scripts\python.exe" -u tools/youtube/api.py auth --channel mikhail --client-file "$env:USERPROFILE\Downloads\ИМЯ_СКАЧАННОГО_JSON.json" --open-browser
& "$env:LOCALAPPDATA\Zerkalius\youtube-api-runtime\Scripts\python.exe" tools/youtube/api.py status --channel mikhail
```

С ранее импортированным общим клиентом `--client-file` можно опустить. Параметр
`--open-browser` открывает Google на том же компьютере. Владелец выбирает нужный
YouTube-канал и подтверждает права. Для `mikhail` ожидается `Verified channel`
с ID `UClRqXH-ow5WtTR8WXqZwE6w`.
Локальный обработчик ждёт 10 минут по умолчанию. Время можно задать через `--timeout-seconds`.
Запрашиваются `youtube.upload` (загрузка видео) и `youtube.readonly` (чтение данных канала
для проверки адресата). После возврата из Google команда сверяет точный ID канала.
Если приложение в режиме Testing, Google-аккаунт выбранного канала должен входить в Test users проекта.

```powershell
& "$env:LOCALAPPDATA\Zerkalius\youtube-api-runtime\Scripts\python.exe" tools/youtube/api.py status
```

Успешный `status` показывает проверенный ID подключённого канала.
Без `--channel` команда перечисляет оба профиля и сверяет каждый активный токен.
Следующие загрузки используют сохранённый токен обновления. Для внешнего приложения Google
в режиме Testing этот токен действует семь дней. Повторное подтверждение требуется,
если срок истёк или Google отозвал доступ.

## Где доступ

На Windows OAuth-клиент, токен и квитанции зашифрованы DPAPI текущего пользователя
в `%APPDATA%\Zerkalius\connections\youtube`. На Linux они хранятся в Secret Service
пользователя с атрибутом `service=zerkalius-youtube`. У каждого канала отдельный
токен. Квитанции загрузок принадлежат профилю `binary`. Команда `import-client`
сохраняет общий Desktop-клиент, а `auth --client-file` использует переданный JSON
для одного входа. Новый активный токен сохраняется после сверки ID канала.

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
