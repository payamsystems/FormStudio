#include <QCoreApplication>
#include <QDebug>
#include <QFile>
#include <QFont>
#include <QFontDatabase>
#include <QGuiApplication>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QMarginsF>
#include <QPageLayout>
#include <QPageSize>
#include <QPdfWriter>
#include <QRegularExpression>
#include <QTextDocument>
#include <QTextFrame>
#include <QTextOption>
#include <QTextTable>
#include <QTextTableFormat>
#include <QStringList>
#include <algorithm>

static QString directionIsolates(QString html)
{
    html.replace(QRegularExpression(R"(<bdi\s+dir=["']ltr["']\s*>)", QRegularExpression::CaseInsensitiveOption),
                 QStringLiteral("&#x2066;"));
    html.replace(QRegularExpression(R"(<bdi\s+dir=["']rtl["']\s*>)", QRegularExpression::CaseInsensitiveOption),
                 QStringLiteral("&#x2067;"));
    html.replace(QRegularExpression(R"(</bdi\s*>)", QRegularExpression::CaseInsensitiveOption),
                 QStringLiteral("&#x2069;"));
    return html;
}

static QString reverseTableColumns(QString html)
{
    const QRegularExpression rowExpression(
        R"(<tr([^>]*)>(.*?)</tr>)",
        QRegularExpression::CaseInsensitiveOption | QRegularExpression::DotMatchesEverythingOption);
    const QRegularExpression cellExpression(
        R"(<(?:td|th)\b[^>]*>.*?</(?:td|th)>)",
        QRegularExpression::CaseInsensitiveOption | QRegularExpression::DotMatchesEverythingOption);

    QString output;
    qsizetype cursor = 0;
    auto rowMatch = rowExpression.globalMatch(html);
    while (rowMatch.hasNext()) {
        const auto match = rowMatch.next();
        output += html.mid(cursor, match.capturedStart() - cursor);

        QStringList cells;
        auto cellMatch = cellExpression.globalMatch(match.captured(2));
        while (cellMatch.hasNext())
            cells.append(cellMatch.next().captured(0));

        if (cells.size() > 1)
            std::reverse(cells.begin(), cells.end());

        output += QStringLiteral("<tr") + match.captured(1) + QStringLiteral(">")
            + (cells.isEmpty() ? match.captured(2) : cells.join(QString()))
            + QStringLiteral("</tr>");
        cursor = match.capturedEnd();
    }
    output += html.mid(cursor);
    return output;
}

static QString fixtureBlock(const QJsonObject &fixture)
{
    const QString id = fixture.value("id").toString();
    if (id == "PAGE-01")
        return {};

    const QString direction = fixture.value("direction").toString("rtl");
    const QString label = fixture.value("label").toString();
    QString markup = reverseTableColumns(directionIsolates(fixture.value("markup").toString()));

    QString fontStyle;
    if (fixture.contains("fontFamily")) {
        // Deliberately request a missing family to exercise Qt's fallback path.
        fontStyle = QStringLiteral(" style=\\"font-family:'FormStudio-Missing-Test-Font';\\"");
    }

    const QString heading = QStringLiteral("&#x2066;")
        + (id + QStringLiteral(" — ") + label).toHtmlEscaped()
        + QStringLiteral("&#x2069;");

    return QStringLiteral(
        "<div class=\\"case\\" dir=\\"%1\\"%2>"
        "<h2>%3</h2>"
        "<div class=\\"case-content\\">%4</div>"
        "</div>")
        .arg(direction, fontStyle, heading, markup);
}

static void setTableDirection(QTextFrame *frame, Qt::LayoutDirection direction)
{
    for (auto it = frame->begin(); !it.atEnd(); ++it) {
        QTextFrame *child = it.currentFrame();
        if (!child)
            continue;
        if (auto *table = dynamic_cast<QTextTable *>(child)) {
            QTextTableFormat format = table->format();
            format.setLayoutDirection(direction);
            table->setFormat(format);
        }
        setTableDirection(child, direction);
    }
}

static QString repeatedRowsTable()
{
    QString rows;
    for (int i = 1; i <= 60; ++i) {
        const QString number = QString::number(i);
        const QString rowId = QStringLiteral("ROW-%1").arg(i, 3, 10, QLatin1Char('0'));
        rows += QStringLiteral(
            "<tr>"
            "<td>&#x2066;1,250.00&#x2069;</td>"
            "<td>&#x2066;%2&#x2069;</td>"
            "<td>ردیف آزمایشی %1 — خدمات و مستندات</td>"
            "<td dir=\\"ltr\\">%1</td>"
            "</tr>").arg(number, rowId);
    }

    return QStringLiteral(
        "<div class=\\"case\\" dir=\\"rtl\\">"
        "<h2>&#x2066;PAGE-01 — جدول چندصفحه‌ای، ۶۰ ردیف&#x2069;</h2>"
        "<table class=\\"long-table\\">"
        "<thead><tr><th>مبلغ</th><th>شناسه</th><th>شرح</th><th>#</th></tr></thead>"
        "<tbody>%1</tbody></table></div>").arg(rows);
}

int main(int argc, char *argv[])
{
    QGuiApplication app(argc, argv);
    if (argc < 3) {
        qCritical() << "Usage: formstudio-qt-corpus <corpus.json> <output.pdf> [font-file]";
        return 2;
    }

    const QString inputPath = QString::fromLocal8Bit(argv[1]);
    const QString outputPath = QString::fromLocal8Bit(argv[2]);

    if (argc >= 4) {
        const QString fontPath = QString::fromLocal8Bit(argv[3]);
        const int fontId = QFontDatabase::addApplicationFont(fontPath);
        if (fontId < 0) {
            qCritical() << "Failed to register comparison font:" << fontPath;
            return 3;
        }
        qInfo() << "Registered font file:" << fontPath
                << QFontDatabase::applicationFontFamilies(fontId);
    }

    QFile input(inputPath);
    if (!input.open(QIODevice::ReadOnly)) {
        qCritical() << "Cannot open corpus:" << inputPath << input.errorString();
        return 4;
    }

    const QByteArray sourceBytes = input.readAll();
    const QString sourceText = QString::fromUtf8(sourceBytes);
    const int sourceZwnjCount = sourceText.count(QChar(0x200C));

    QJsonParseError parseError;
    const QJsonDocument json = QJsonDocument::fromJson(sourceBytes, &parseError);
    if (parseError.error != QJsonParseError::NoError || !json.isObject()) {
        qCritical() << "Invalid corpus JSON:" << parseError.errorString();
        return 5;
    }

    const QJsonArray fixtures = json.object().value("fixtures").toArray();
    if (fixtures.isEmpty()) {
        qCritical() << "Corpus has no fixtures";
        return 6;
    }

    QString body;
    for (const QJsonValue &value : fixtures) {
        if (value.isObject())
            body += fixtureBlock(value.toObject());
    }
    body += repeatedRowsTable();

    const QString html = QStringLiteral(
        "<html><head><meta charset=\\"utf-8\\"/>"
        "<style>"
        "body { font-family: 'Noto Sans Arabic'; font-size: 10pt; color: #202a35; }"
        "h1 { font-size: 18pt; font-weight: bold; margin-bottom: 12px; }"
        "h2 { font-size: 10pt; font-weight: bold; margin-top: 5px; margin-bottom: 5px; }"
        ".case { margin-bottom: 10px; padding: 6px; border: 1px solid #d5d9dc; }"
        ".case-content { line-height: 1.7; }"
        "table { width: 100%; border-collapse: collapse; }"
        "th, td { border: 1px solid #c8ceca; padding: 4px; }"
        "th { background-color: #e8eeeb; font-weight: bold; }"
        "thead { background-color: #e8eeeb; }"
        ".long-table { font-size: 9pt; }"
        "</style></head><body>"
        "<h1 dir=\\"rtl\\">مجموعه آزمون مشترک FormStudio — Qt 6</h1>"
        "<p dir=\\"ltr\\">Shared rendering corpus v%1</p>"
        "%2"
        "</body></html>")
        .arg(json.object().value("schemaVersion").toString("unknown"), body);

    QTextDocument document;
    document.setDefaultFont(QFont(QStringLiteral("Noto Sans Arabic"), 10));
    QTextOption textOption = document.defaultTextOption();
    textOption.setTextDirection(Qt::RightToLeft);
    textOption.setWrapMode(QTextOption::WordWrap);
    document.setDefaultTextOption(textOption);
    document.setMetaInformation(QTextDocument::DocumentTitle,
                                QStringLiteral("FormStudio Qt 6 Rendering Corpus"));
    document.setHtml(html);

    // Instrument the source -> rich-text parser boundary before PDF generation.
    // These counts are diagnostic evidence; they do not imply correct PDF mappings.
    const QString rawDocumentText = document.toRawText();
    const QString plainDocumentText = document.toPlainText();
    const int rawDocumentZwnjCount = rawDocumentText.count(QChar(0x200C));
    const int plainDocumentZwnjCount = plainDocumentText.count(QChar(0x200C));
    qInfo() << "Source JSON U+200C count:" << sourceZwnjCount;
    qInfo() << "QTextDocument toRawText U+200C count:" << rawDocumentZwnjCount;
    qInfo() << "QTextDocument toPlainText U+200C count:" << plainDocumentZwnjCount;

    // RTL table rows are reversed before parsing because Qt preserves source cell order.
    // Also set QTextTable layout direction so cell-level layout follows the RTL corpus.
    setTableDirection(document.rootFrame(), Qt::RightToLeft);

    QPdfWriter writer(outputPath);
    writer.setTitle(QStringLiteral("FormStudio — Qt 6 Rendering Corpus"));
    writer.setCreator(QStringLiteral("FormStudio Qt 6/QTextDocument POC"));
    writer.setResolution(96);

    const QPageLayout pageLayout(
        QPageSize(QPageSize::A4),
        QPageLayout::Portrait,
        QMarginsF(12.0, 14.0, 12.0, 18.0),
        QPageLayout::Millimeter);
    if (!writer.setPageLayout(pageLayout)) {
        qCritical() << "Failed to configure A4 PDF page layout";
        return 7;
    }

    document.print(&writer);

    qInfo() << "Qt version:" << qVersion();
    qInfo() << "Output PDF:" << outputPath;
    qInfo() << "Fixture count:" << fixtures.size();
    return 0;
}
