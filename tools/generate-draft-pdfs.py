"""Optional: regenerate printable draft PDFs from content/drafts.json.
Requires reportlab, matplotlib, pillow. Bundled PDFs need no Python to use.
"""
from pathlib import Path
import hashlib, html, io, json, re, tempfile
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, KeepTogether, PageBreak, Image as PDFImage
from matplotlib.mathtext import math_to_image
from PIL import Image
root=Path(__file__).resolve().parent.parent
out=root/'content/downloads';out.mkdir(exist_ok=True)
# Use an available open font; standard Helvetica remains a portable fallback.
font_paths=[Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'),Path('/Library/Fonts/Arial.ttf')]
font='Helvetica'
for path in font_paths:
 if path.exists():
  pdfmetrics.registerFont(TTFont('PaperSans',str(path)));font='PaperSans';break
styles=getSampleStyleSheet()
for name in ['Normal','BodyText','Heading1','Heading2','Heading3','Title']:
 styles[name].fontName=font
styles.add(ParagraphStyle(name='PBBody',fontName=font,fontSize=10,leading=19,spaceAfter=12,textColor=colors.HexColor('#343047')))
styles.add(ParagraphStyle(name='PBMeta',fontName=font,fontSize=8,leading=13,textColor=colors.HexColor('#81728e'),spaceAfter=15))
styles['Title'].fontSize=25;styles['Title'].leading=33;styles['Title'].spaceAfter=19
styles['Heading2'].fontSize=14;styles['Heading2'].leading=24;styles['Heading2'].spaceBefore=20
cache=Path(tempfile.mkdtemp(prefix='pb-formula-'));failures=[]
def markup(text):
 parts=re.split(r'(\$\$.*?\$\$|(?<!\\)\$(?:\\.|[^$])*?(?<!\\)\$)',text,flags=re.S)
 result=[]
 for part in parts:
  if part.startswith('$') and part.endswith('$'):
   formula=part.strip('$').strip().replace('\\text{','\\mathrm{')
   formula=re.sub(r'\\frac\s*([0-9])\s*([0-9])',r'\\frac{\1}{\2}',formula)
   key=hashlib.sha256(formula.encode()).hexdigest()[:18];dest=cache/(key+'.png')
   try:
    if not dest.exists():math_to_image('$'+formula+'$',dest,dpi=170,color='#343047')
    with Image.open(dest) as im:w,h=im.size
    width=w*72/170;height=h*72/170
    factor=min(1,440/max(width,1))
    result.append(f'<img src="{dest}" width="{width*factor:.2f}" height="{height*factor:.2f}" valign="-3"/>')
   except Exception:
    failures.append(formula);result.append(html.escape(formula))
  else:result.append(html.escape(part).replace('\n','<br/>'))
 text=''.join(result)
 text=re.sub(r'\*\*(.+?)\*\*',r'<b>\1</b>',text)
 return text

def md(text,story):
 for block in re.split(r'\n\s*\n',text.strip()):
  if not block.strip():continue
  diagram=re.fullmatch(r'!\[[^\]]*\]\((/diagrams/[^)]+)\)',block.strip())
  if diagram:
   image=root/'web/static'/diagram[1].lstrip('/')
   story.append(PDFImage(str(image),width=300,height=181));continue
  if block.startswith('## '):story.append(Paragraph(markup(block[3:]),styles['Heading2']))
  elif block.startswith('# '):story.append(Paragraph(markup(block[2:]),styles['Heading1']))
  else:story.append(Paragraph(markup(block),styles['PBBody']))

def decorate(c,doc):
 c.saveState();w,h=doc.pagesize
 c.setFillColor(colors.HexColor('#6239b5'));c.rect(0,h-13,w,13,fill=1,stroke=0)
 c.setFont(font,9);c.drawString(45,h-39,'PAPER BAOBAB  /  ORIGINAL COLLECTION')
 c.setFont(font,7);c.setFillColor(colors.HexColor('#9277a2'));c.drawString(45,29,'DRAFT - AWAITING CLIENT REVIEW  |  Not an official examination paper')
 c.drawRightString(w-45,29,str(doc.page));c.restoreState()
for r in json.loads((root/'content/drafts.json').read_text()):
 story=[Paragraph(html.escape(r['title']),styles['Title']),Paragraph(html.escape(r['board']+' / '+r['qualification']+' / Mathematics'),styles['PBMeta']),Paragraph('AI-assisted original draft. Mathematical correctness, marking and syllabus alignment require client approval.',styles['PBMeta'])]
 md(r['content'],story)
 for q in r['questions']:
  story.append(Paragraph('Question '+q['number']+'  ['+str(q['marks'])+' marks]',styles['Heading2']))
  md(q['prompt'],story);story.append(Spacer(1,32))
 if r['questions'] and r['kind']!='Practice paper':
  story.append(PageBreak());story.append(Paragraph('Suggested worked solutions',styles['Title']))
  for q in r['questions']:
   story.append(Paragraph('Question '+q['number'],styles['Heading2']));md(q['solution'],story)
 story.append(Spacer(1,25));story.append(Paragraph(html.escape(r['attribution']),styles['PBMeta']))
 doc=SimpleDocTemplate(str(out/(r['slug']+'.pdf')),leftMargin=45,rightMargin=45,topMargin=65,bottomMargin=50,title=r['title'],author='Paper Baobab')
 doc.build(story,onFirstPage=decorate,onLaterPages=decorate)
print('Generated',len(list(out.glob('*.pdf'))),'draft PDFs. Formula fallbacks:',len(set(failures)))
if failures:print('\n'.join(sorted(set(failures))))
