<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use RuntimeException;
use SimpleXMLElement;
use ZipArchive;

/** Minimal dependency-free XLSX/CSV reader and XLSX template builder for candidate import/export. */
class SimpleSpreadsheet
{
    public const CANDIDATE_TEMPLATE_HEADERS = [
        'Full Name',
        'Email',
        'Phone',
        'Position of Interest',
        'Education',
        'Experience',
        'HR Notes',
    ];

    public const CANDIDATE_EXPORT_HEADERS = [
        'Candidate ID',
        'Full Name',
        'Email',
        'Phone',
        'Position of Interest',
        'Education',
        'Experience',
        'CV',
        'HR Notes',
        'Status',
    ];

    public const CANDIDATE_HEADERS = self::CANDIDATE_TEMPLATE_HEADERS;

    /** Builds a valid single-sheet OOXML .xlsx binary with inline text cells. */
    public static function buildXlsxBinary(array $headers, array $rows = [], string $sheetName = 'Kandidat'): string
    {
        $allRows = array_merge([$headers], $rows);
        $sheetRowsXml = '';
        foreach ($allRows as $rIdx => $row) {
            $rowNum = $rIdx + 1;
            $cellsXml = '';
            foreach (array_values($row) as $cIdx => $val) {
                $colRef = self::columnLetter($cIdx + 1).$rowNum;
                $text = htmlspecialchars((string) ($val ?? ''), ENT_XML1 | ENT_COMPAT, 'UTF-8');
                $styleAttr = $rIdx === 0 ? ' s="1"' : '';
                $cellsXml .= "<c r=\"{$colRef}\" t=\"inlineStr\"{$styleAttr}><is><t xml:space=\"preserve\">{$text}</t></is></c>";
            }
            $sheetRowsXml .= "<row r=\"{$rowNum}\">{$cellsXml}</row>";
        }

        $safeSheet = htmlspecialchars(mb_substr($sheetName, 0, 31), ENT_XML1 | ENT_COMPAT, 'UTF-8');

        $tmp = tempnam(sys_get_temp_dir(), 'wf360_xlsx_');
        if ($tmp === false) {
            throw new RuntimeException('Gagal menyiapkan file sementara untuk template Excel.');
        }

        $zip = new ZipArchive();
        if ($zip->open($tmp, ZipArchive::OVERWRITE | ZipArchive::CREATE) !== true) {
            @unlink($tmp);
            throw new RuntimeException('Gagal membuat arsip template Excel (.xlsx).');
        }

        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            .'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            .'<Default Extension="xml" ContentType="application/xml"/>'
            .'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            .'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            .'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            .'</Types>');

        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            .'</Relationships>');

        $zip->addFromString('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            .'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            ."<sheets><sheet name=\"{$safeSheet}\" sheetId=\"1\" r:id=\"rId1\"/></sheets>"
            .'</workbook>');

        $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            .'<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            .'</Relationships>');

        $zip->addFromString('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            .'<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
            .'<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
            .'<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
            .'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            .'<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>'
            .'</styleSheet>');

        $zip->addFromString('xl/worksheets/sheet1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            ."<sheetData>{$sheetRowsXml}</sheetData>"
            .'</worksheet>');

        $zip->close();
        $binary = (string) file_get_contents($tmp);
        @unlink($tmp);

        return $binary;
    }

    /** Parses an uploaded .xlsx or .csv file into ['headers' => string[], 'rows' => array<int, array<string, string>>]. */
    public static function parseUploadedFile(UploadedFile $file): array
    {
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: '');
        $path = $file->getRealPath();
        if (!$path || !is_file($path)) {
            throw new RuntimeException('File upload tidak dapat dibaca.');
        }

        $rawRows = $ext === 'xlsx' ? self::readXlsxRows($path) : self::readCsvRows($path);
        if (count($rawRows) < 1) {
            throw new RuntimeException('File tidak memiliki baris header.');
        }

        $rawHeaders = array_map(static fn ($h) => trim((string) $h), $rawRows[0]);
        $dataRows = [];
        for ($i = 1; $i < count($rawRows); $i++) {
            $values = $rawRows[$i];
            $assoc = [];
            $hasValue = false;
            foreach ($rawHeaders as $colIdx => $header) {
                if ($header === '') {
                    continue;
                }
                $val = trim((string) ($values[$colIdx] ?? ''));
                if ($val !== '') {
                    $hasValue = true;
                }
                $assoc[$header] = $val;
            }
            if ($hasValue) {
                $dataRows[] = ['line' => $i + 1, 'data' => $assoc];
            }
        }

        return ['headers' => $rawHeaders, 'rows' => $dataRows];
    }

    private static function readCsvRows(string $path): array
    {
        $handle = fopen($path, 'rb');
        if ($handle === false) {
            throw new RuntimeException('Gagal membaca file CSV.');
        }

        $firstLine = fgets($handle);
        if ($firstLine === false) {
            fclose($handle);
            return [];
        }
        $firstLine = preg_replace('/^\xEF\xBB\xBF/', '', $firstLine);
        $delimiter = substr_count($firstLine, ';') > substr_count($firstLine, ',') ? ';' : ',';
        rewind($handle);

        $rows = [];
        while (($row = fgetcsv($handle, 0, $delimiter)) !== false) {
            if ($rows === [] && isset($row[0])) {
                $row[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) $row[0]);
            }
            $rows[] = $row;
        }
        fclose($handle);

        return $rows;
    }

    private static function readXlsxRows(string $path): array
    {
        $zip = new ZipArchive();
        if ($zip->open($path) !== true) {
            throw new RuntimeException('File .xlsx tidak valid atau rusak.');
        }

        $sharedStrings = [];
        $ssXml = $zip->getFromName('xl/sharedStrings.xml');
        if ($ssXml !== false) {
            $sx = @simplexml_load_string($ssXml);
            if ($sx instanceof SimpleXMLElement) {
                foreach ($sx->si as $si) {
                    if (isset($si->t)) {
                        $sharedStrings[] = (string) $si->t;
                    } else {
                        $combined = '';
                        foreach ($si->r as $run) {
                            $combined .= (string) ($run->t ?? '');
                        }
                        $sharedStrings[] = $combined;
                    }
                }
            }
        }

        $sheetPath = self::resolveFirstSheetPath($zip);
        $sheetXml = $zip->getFromName($sheetPath);
        $zip->close();

        if ($sheetXml === false) {
            throw new RuntimeException('Worksheet pertama pada file .xlsx tidak ditemukan.');
        }

        $ws = @simplexml_load_string($sheetXml);
        if (!$ws instanceof SimpleXMLElement || !isset($ws->sheetData)) {
            throw new RuntimeException('Struktur XML worksheet .xlsx tidak valid.');
        }

        $rows = [];
        foreach ($ws->sheetData->row as $rowNode) {
            $rowArr = [];
            $maxIdx = -1;
            $fallbackIdx = 0;
            foreach ($rowNode->c as $cell) {
                $ref = (string) ($cell['r'] ?? '');
                $colIdx = $ref !== '' ? self::columnIndexFromRef($ref) : $fallbackIdx;
                $fallbackIdx = $colIdx + 1;
                $maxIdx = max($maxIdx, $colIdx);
                $rowArr[$colIdx] = self::extractXlsxCellValue($cell, $sharedStrings);
            }
            if ($maxIdx < 0) {
                continue;
            }
            $dense = [];
            for ($c = 0; $c <= $maxIdx; $c++) {
                $dense[] = $rowArr[$c] ?? '';
            }
            $rows[] = $dense;
        }

        return $rows;
    }

    private static function resolveFirstSheetPath(ZipArchive $zip): string
    {
        if ($zip->locateName('xl/worksheets/sheet1.xml') !== false) {
            return 'xl/worksheets/sheet1.xml';
        }

        $wbXml = $zip->getFromName('xl/workbook.xml');
        $relsXml = $zip->getFromName('xl/_rels/workbook.xml.rels');
        if ($wbXml !== false && $relsXml !== false) {
            $wb = @simplexml_load_string($wbXml);
            $rels = @simplexml_load_string($relsXml);
            if ($wb && $rels && isset($wb->sheets->sheet[0])) {
                $nsAttrs = $wb->sheets->sheet[0]->attributes('http://schemas.openxmlformats.org/officeDocument/2006/relationships');
                $rId = (string) ($nsAttrs['id'] ?? '');
                foreach ($rels->Relationship as $rel) {
                    if ((string) ($rel['Id'] ?? '') === $rId) {
                        return 'xl/'.ltrim((string) $rel['Target'], '/');
                    }
                }
            }
        }

        return 'xl/worksheets/sheet1.xml';
    }

    private static function extractXlsxCellValue(SimpleXMLElement $cell, array $sharedStrings): string
    {
        $type = (string) ($cell['t'] ?? '');
        if ($type === 's') {
            $idx = (int) ($cell->v ?? -1);
            return $sharedStrings[$idx] ?? '';
        }
        if ($type === 'inlineStr') {
            if (isset($cell->is->t)) {
                return (string) $cell->is->t;
            }
            $combined = '';
            if (isset($cell->is->r)) {
                foreach ($cell->is->r as $run) {
                    $combined .= (string) ($run->t ?? '');
                }
            }
            return $combined;
        }

        return (string) ($cell->v ?? '');
    }

    private static function columnLetter(int $index): string
    {
        $letter = '';
        while ($index > 0) {
            $mod = ($index - 1) % 26;
            $letter = chr(65 + $mod).$letter;
            $index = intdiv($index - 1, 26);
        }

        return $letter;
    }

    private static function columnIndexFromRef(string $ref): int
    {
        if (!preg_match('/^([A-Z]+)/i', $ref, $m)) {
            return 0;
        }
        $letters = strtoupper($m[1]);
        $num = 0;
        for ($i = 0; $i < strlen($letters); $i++) {
            $num = $num * 26 + (ord($letters[$i]) - 64);
        }

        return max(0, $num - 1);
    }
}
