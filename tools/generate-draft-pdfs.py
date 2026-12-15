"""Optional local regeneration of clean student PDFs. Never overwrites preserved uploads.
Requires reportlab, matplotlib and pillow. Prebuilt PDFs are included in the update.
Editorial status remains in Sanity; these PDFs do not claim approval or official status.
"""
from pathlib import Path
import hashlib, html, json, re, tempfile
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, KeepTogether, NextPageTemplate, PageBreak, Image as PDFImage, Table, TableStyle
from matplotlib.mathtext import math_to_image
from matplotlib.font_manager import FontProperties
from PIL import Image
root=Path(__file__).resolve().parent.parent
out=root/'content/printables';out.mkdir(exist_ok=True)
ink=colors.HexColor('#242235');purple=colors.HexColor('#5126b6');muted=colors.HexColor('#625b72')
font='Times-Roman';bold='Times-Bold';italic='Times-Italic'
for name,filename in [('PaperSerif','DejaVuSerif.ttf'),('PaperSerifBold','DejaVuSerif-Bold.ttf'),('PaperSerifItalic','DejaVuSerif-Italic.ttf')]:
 path=Path('/usr/share/fonts/truetype/dejavu')/filename
 if path.exists():pdfmetrics.registerFont(TTFont(name,str(path)))
if 'PaperSerif' in pdfmetrics.getRegisteredFontNames():font='PaperSerif';bold='PaperSerifBold'
styles={
 'body':ParagraphStyle('Body',fontName=font,fontSize=11,leading=17,textColor=ink,spaceAfter=10),
 'small':ParagraphStyle('Small',fontName='Helvetica',fontSize=8,leading=12,textColor=muted,spaceAfter=8),
 'h2':ParagraphStyle('H2',fontName=bold,fontSize=13,leading=18,textColor=purple,spaceBefore=12,spaceAfter=9),
 'title':ParagraphStyle('Title',fontName=bold,fontSize=21,leading=25,textColor=ink),
}
cache=Path(tempfile.mkdtemp(prefix='pb-student-math-'));failures=[]
PAGE_W,PAGE_H=595.28,841.89;LEFT=42;GAP=25;FULL=PAGE_W-2*LEFT;COL=(FULL-GAP)/2

def markup(text, max_width=COL):
 result=[]
 for part in re.split(r'(\$\$.*?\$\$|(?<!\\)\$(?:\\.|[^$])*?(?<!\\)\$)',text,flags=re.S):
  if part.startswith('$') and part.endswith('$'):
   formula=part.strip('$').strip().replace('\\text{','\\mathrm{')
   formula=re.sub(r'\\frac\s*([0-9])\s*([0-9])',r'\\frac{\1}{\2}',formula)
   dest=cache/(hashlib.sha256(formula.encode()).hexdigest()[:18]+'.png')
   try:
    if not dest.exists():math_to_image('$'+formula+'$',dest,dpi=200,color='#242235',prop=FontProperties(family='DejaVu Serif',size=11))
    with Image.open(dest) as image:w,h=image.size
    width=w*72/200;height=h*72/200;factor=min(1,(max_width-3)/max(width,1))
    result.append(f'<img src="{dest}" width="{width*factor:.2f}" height="{height*factor:.2f}" valign="-3"/>')
   except Exception as error:failures.append((formula,str(error)));result.append(html.escape(formula))
  else:result.append(html.escape(part).replace('\n','<br/>'))
 text=''.join(result);return re.sub(r'\*\*(.+?)\*\*',r'<b>\1</b>',text)

def md(text, story, width=COL):
 for block in re.split(r'\n\s*\n',text.strip()):
  if not block.strip():continue
  diagram=re.fullmatch(r'!\[[^\]]*\]\((/diagrams/[^)]+)\)',block.strip())
  if diagram:
   image=root/'web/static'/diagram[1].lstrip('/')
   with Image.open(image) as im:w,h=im.size
   size=min(width,w*72/150);story.append(PDFImage(str(image),width=size,height=size*h/w));story.append(Spacer(1,10));continue
  if block.startswith('## '):story.append(Paragraph(markup(block[3:],width),styles['h2']))
  elif block.startswith('# '):story.append(Paragraph(markup(block[2:],width),styles['h2']))
  else:story.append(Paragraph(markup(block,width),styles['body']))

def signature(resource):
 return json.dumps({k:resource[k] for k in ['title','board','qualification','subject','content','questions']},ensure_ascii=False,separators=(',',':'))

manifest={}
sources=json.loads((root/'content/drafts.json').read_text())
for resource in sources:
 r=resource;has_questions=bool(r['questions']);width=COL if has_questions else FULL
 title=Paragraph(html.escape(r['title']),styles['title']);_,title_h=title.wrap(FULL,150)
 first_top=PAGE_H-93-title_h
 def decorate(canvas,doc,first=False,r=r,title=title,title_h=title_h):
  canvas.saveState();canvas.setFillColor(purple);canvas.setFont('Helvetica-Bold',8);canvas.drawString(LEFT,PAGE_H-31,'PAPER BAOBAB ORIGINAL')
  canvas.setFillColor(muted);canvas.setFont('Helvetica',8);canvas.drawRightString(PAGE_W-LEFT,PAGE_H-31,r['board']+' / '+r['qualification']+' / '+r['subject'])
  canvas.setStrokeColor(colors.HexColor('#c9bfdc'));canvas.line(LEFT,PAGE_H-42,PAGE_W-LEFT,PAGE_H-42)
  if first:
   title.drawOn(canvas,LEFT,PAGE_H-55-title_h);canvas.setFont('Helvetica',8);canvas.setFillColor(muted);canvas.drawString(LEFT,PAGE_H-72-title_h,r['kind']+'  |  Independent practice material')
  canvas.setStrokeColor(colors.HexColor('#ddd8e5'));canvas.line(LEFT,38,PAGE_W-LEFT,38)
  canvas.setFillColor(muted);canvas.setFont('Helvetica',7);canvas.drawString(LEFT,25,'Paper Baobab Original  |  Mathematics');canvas.drawRightString(PAGE_W-LEFT,25,str(doc.page));canvas.restoreState()
 def frames(top,columns):
  return [Frame(LEFT+i*(COL+GAP),48,COL if columns else FULL,top-48,id='column'+str(i),leftPadding=0,rightPadding=0,topPadding=0,bottomPadding=0) for i in range(2 if columns else 1)]
 doc=BaseDocTemplate(str(out/(r['slug']+'.pdf')),pagesize=(PAGE_W,PAGE_H),title=r['title'],author='Paper Baobab',subject='Paper Baobab Original Mathematics')
 doc.addPageTemplates([
  PageTemplate(id='first',frames=frames(first_top,False),onPage=lambda c,d:decorate(c,d,True),autoNextPageTemplate='questions'),
  PageTemplate(id='questions',frames=frames(PAGE_H-58,False),onPage=decorate),
  PageTemplate(id='solutions',frames=frames(PAGE_H-58,False),onPage=decorate),
 ])
 story=[];md(r.get('content',''),story,FULL)
 question_story=[]
 for q in r['questions']:
  heading=Table([[Paragraph(html.escape(q['number']),ParagraphStyle('Number',fontName=bold,fontSize=18,leading=23,textColor=ink)),Paragraph('['+str(q['marks'])+']',styles['small'])]],colWidths=[width-30,30])
  heading.setStyle(TableStyle([('LINEBELOW',(0,0),(-1,-1),.5,colors.HexColor('#aaa0ba')),('LEFTPADDING',(0,0),(-1,-1),0),('RIGHTPADDING',(0,0),(-1,-1),0),('BOTTOMPADDING',(0,0),(-1,-1),5),('ALIGN',(-1,0),(-1,0),'RIGHT')]))
  prompt=[];md(q['prompt'],prompt,width)
  question_story.append([Spacer(1,10),heading,Spacer(1,8)]+prompt+[Spacer(1,22)])
 if question_story:
  weights=[sum(item.wrap(COL,1000)[1] for item in block) for block in question_story]
  cuts=range(1,len(weights)) if len(weights)>1 else [1]
  split=min(cuts,key=lambda i:abs(sum(weights[:i])-sum(weights[i:])))
  left=[item for block in question_story[:split] for item in block];right=[item for block in question_story[split:] for item in block]
  spread=Table([[left,'',right]],colWidths=[COL,GAP,COL],hAlign='LEFT',splitInRow=1)
  spread.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),0),('RIGHTPADDING',(0,0),(-1,-1),0),('TOPPADDING',(0,0),(-1,-1),0),('BOTTOMPADDING',(0,0),(-1,-1),0)]))
  story.append(spread)
 if has_questions and r['kind']!='Practice paper':
  story.extend([NextPageTemplate('solutions'),PageBreak(),Paragraph('Worked solutions',styles['title']),Spacer(1,20)])
  for q in r['questions']:
   story.append(Paragraph('Question '+q['number'],styles['h2']));md(q['solution'],story,FULL)
 doc.build(story)
 pdf=(out/(r['slug']+'.pdf')).read_bytes();manifest[r['slug']]={'pdfSha256':hashlib.sha256(pdf).hexdigest(),'sourceSha256':hashlib.sha256(signature(r).encode()).hexdigest()}
if failures:raise RuntimeError('Mathematics rendering failed; no clean edition should be imported: '+repr(failures))
(out/'sources.json').write_text(json.dumps(sources,ensure_ascii=False,indent=2)+'\n')
(out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('Generated',len(manifest),'clean student PDFs. Preserved uploads were not changed.')
