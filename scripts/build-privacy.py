from pathlib import Path
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_LEFT
root=Path(__file__).resolve().parent.parent
output=root/'public/documents/privacy-policy.pdf'
sections=[
('Scope', 'This notice describes the local Collectiv Gallery study website. The gallery, contact details and programme are educational content. This is not a public online shop. Updated 11 November 2026.'),
('Information stored', 'Registration stores a username, email, password hash, role, registration time and last login. Feedback stores your message, subject, optional rating, status and creation date. Orders store selected tickets, quantities, price snapshots, totals, visit dates and time slots. Activity records sign-in, sign-out, profile changes, password changes, feedback and order placement.'),
('Why the website uses it', 'The data supports account access, profile editing, feedback, educational orders and the activity log. The administrator can manage ticket offers, edit artwork information, manage accounts and moderate reviews. Your private messages, orders and activity are shown to you; the administrator can access administrative records. The app has no email delivery, payment processing or shipping.'),
('Sessions and browser storage', 'The gallery.sid cookie contains a session identifier, not your password. Sessions are stored in PostgreSQL and can contain the signed-in user, ticket cart, recent search queries and viewed tickets or artworks. Sessions normally expire after one day, or 30 days when Remember me is selected. Signing out ends the current session. Browser localStorage keeps ticket selections with visit dates and quantities, separately for guests and accounts. Prices are calculated on the server.'),
('Storage and retention', 'Application data is held in the local PostgreSQL Docker database. Account records, orders and activity remain until removed by the administrator. You can delete your own reviews in Account. Expired sessions are cleaned periodically. Clearing browser storage removes the local cart copy; an account cart can still be restored from the database.'),
('Passwords and access', 'Passwords are stored as bcrypt hashes. Session cookies use HttpOnly and SameSite settings. The local development site uses HTTP. Use sample details and a password unique to this educational project. Administrators can edit or delete accounts but cannot read plaintext passwords from the database.'),
('External resources', 'The contact page embeds Google Maps and links to OpenStreetMap. Font styles may load Google Fonts; local font copies are also included. These providers may receive connection details when their resources load. Social links open external services when selected. Their own privacy policies apply to those services.'),
('Your options', 'You can edit your profile, change your password, view orders and activity, delete your reviews, remove cart visits and sign out. For account deletion, contact the project administrator. Deleting an account removes its linked reviews, orders, cart and activity from the application database.')
]
style=ParagraphStyle('Body',fontName='Helvetica',fontSize=10,leading=14,textColor=HexColor('#222222'),spaceAfter=10)
heading=ParagraphStyle('Heading',parent=style,fontName='Helvetica-Bold',fontSize=11,leading=14,spaceBefore=5,spaceAfter=4)
title=ParagraphStyle('Title',parent=style,fontName='Helvetica-Bold',fontSize=25,leading=29,spaceAfter=8)
sub=ParagraphStyle('Subtitle',parent=style,fontSize=10,textColor=HexColor('#666666'),spaceAfter=20)
story=[Paragraph('Collectiv Gallery',sub),Paragraph('Privacy policy',title),Paragraph('Local educational website',sub)]
for name,text in sections:story.extend([Paragraph(name,heading),Paragraph(text,style)])
def footer(canvas,doc):
 canvas.setStrokeColor(HexColor('#dddddd'));canvas.line(48,40,547,40)
 canvas.setFont('Helvetica',9);canvas.setFillColor(HexColor('#666666'));canvas.drawString(48,26,'Collectiv Gallery | Privacy policy');canvas.drawRightString(547,26,str(doc.page))
doc=SimpleDocTemplate(str(output),pagesize=(595,842),leftMargin=48,rightMargin=48,topMargin=42,bottomMargin=54,title='Collectiv Gallery Privacy Policy',author='Collectiv Gallery')
doc.build(story,onFirstPage=footer,onLaterPages=footer)
(root/'docs/privacy-policy.txt').write_text('Collectiv Gallery Privacy Policy\nUpdated 11 November 2026\n\n'+'\n\n'.join(name+'\n'+text for name,text in sections)+'\n')
print(output)
