"""Inspect sample A4 page bounds, repeated headers, line integrity and extracted totals."""
from pathlib import Path
import re
import pymupdf

for path in Path('output/pdf').glob('*.pdf'):
    doc = pymupdf.open(path)
    all_text = '\n'.join(page.get_text() for page in doc)
    assert doc.page_count > 0
    for page in doc:
        assert abs(page.rect.width - 595.28) < 0.1
        assert abs(page.rect.height - 841.89) < 0.1
        text = page.get_text()
        assert 'DESCRIPTION' in text and 'UNIT RATE' in text and 'AMOUNT' in text
        assert 'DEMO - NOT FOR PAYMENT' in text and '00-0000-0000000-00' in text
        for word in page.get_text('words'):
            x0, y0, x1, y1 = word[:4]
            assert x0 >= 40 and x1 <= 556 and y0 >= 35 and y1 <= 822, word
        page.get_pixmap(matrix=pymupdf.Matrix(1.4, 1.4)).save(
            f'tmp/pdfs/{path.stem}-{page.number + 1}.png')
    if 'MULTIPAGE' in path.name:
        assert doc.page_count > 1
        assert '$48,791.05' in all_text and '$48,691.05' in all_text
        for i in range(1, 43):
            pages = [p for p in doc if re.search(rf'Item {i}:', p.get_text())]
            assert len(pages) == 1, f'Item {i} missing or duplicated'
            assert 'fabrication and installation as specified for this project.' in pages[0].get_text()
        assert 'Test paragraph 20.' in all_text
    else:
        assert doc.page_count == 1
        assert '$3,960.00' in all_text and '$594.00' in all_text and '$4,554.00' in all_text
    print(f'PASS {path.name}: {doc.page_count} A4 page(s)')
