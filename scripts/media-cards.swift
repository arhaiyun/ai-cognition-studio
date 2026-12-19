// Render a four-panel Chinese carousel locally with macOS AppKit.
// swift scripts/media-cards.swift .private/social-publish/<slug>
import AppKit

struct Panel: Decodable {
    let label, aside, art, foot: String
    let title, lines: [String]
}
struct Article: Decodable {
    let brand: String
    let series: String?
    let cards: [Panel]
}
guard CommandLine.arguments.count == 2 else { fatalError("Expected post directory") }
let base = URL(fileURLWithPath:CommandLine.arguments[1],isDirectory:true)
let article = try JSONDecoder().decode(Article.self, from:Data(contentsOf:base.appendingPathComponent("post.json")))
let rowCounts = ["audio":2,"cups":2,"rows":3,"note":5]
guard article.cards.count == 4, article.cards.allSatisfy({ panel in
    panel.title.count == 2 && rowCounts[panel.art] == panel.lines.count &&
      (!["rows","note"].contains(panel.art) || panel.lines.allSatisfy { $0.split(separator:"|").count == 2 && $0.filter { $0 == "|" }.count == 1 })
}) else {
    fputs("Expected four panels. Check each title, layout and line count.\n",stderr)
    exit(1)
}
let dir = base.appendingPathComponent("cards")
try FileManager.default.createDirectory(at:dir, withIntermediateDirectories:true)
let w:CGFloat = 1080, h:CGFloat = 1440
func color(_ rgb:Int, _ alpha:CGFloat = 1) -> NSColor {
    NSColor(srgbRed: CGFloat(rgb >> 16)/255, green:CGFloat((rgb >> 8) & 255)/255, blue:CGFloat(rgb & 255)/255, alpha:alpha)
}
let ink = color(0x0a1628), blue = color(0x4285f4), sky = color(0x99c4ff)
let white = NSColor.white, sub = color(0xc1d0e6), muted = color(0x839bbb), line = color(0x354766)
func rect(_ x:CGFloat,_ y:CGFloat,_ width:CGFloat,_ height:CGFloat) -> NSRect {
    NSRect(x:x,y:h-y-height,width:width,height:height)
}
func fill(_ x:CGFloat,_ y:CGFloat,_ width:CGFloat,_ height:CGFloat,_ c:NSColor,_ r:CGFloat = 0) {
    c.setFill()
    NSBezierPath(roundedRect:rect(x,y,width,height),xRadius:r,yRadius:r).fill()
}
func text(_ s:String,_ x:CGFloat,_ y:CGFloat,_ size:CGFloat,_ c:NSColor,_ style:String = "Medium",_ limit:CGFloat = 920,_ align:CGFloat = 0) {
    let name = style == "mono" ? "Menlo-Bold" : "PingFangSC-" + style
    var f = NSFont(name:name,size:size)!
    let str = s as NSString
    let width = str.size(withAttributes:[.font:f]).width
    if width > limit { f = NSFont(name:name,size:floor(size * limit/width))! }
    precondition(f.pointSize >= size*0.8, "Shorten line: " + s)
    let dims = str.size(withAttributes:[.font:f])
    str.draw(at:NSPoint(x:x - align*dims.width, y:h-y-dims.height),withAttributes:[.font:f,.foregroundColor:c])
}
func cup(_ x:CGFloat,_ y:CGFloat,_ n:Int) {
    let r:CGFloat = 66, d:CGFloat = 161
    let path=NSBezierPath()
    path.move(to: NSPoint(x:x-r,y:h-y))
    path.line(to: NSPoint(x:x-r+16,y:h-y-d))
    path.curve(to:NSPoint(x:x+r-16,y:h-y-d),controlPoint1:NSPoint(x:x-35,y:h-y-d-14),controlPoint2:NSPoint(x:x+35,y:h-y-d-14))
    path.line(to: NSPoint(x:x+r,y:h-y))
    path.close()
    NSGraphicsContext.saveGraphicsState()
    path.addClip()
    fill(x-r,y,2*r,d+16,color(0xb1d0ff,0.25))
    let level = y + CGFloat([58,37,45,61,43][n])
    fill(x-r,level,2*r,d,blue)
    sky.setFill()
    NSBezierPath(ovalIn:rect(x-r+4,level-10,2*r-8,20)).fill()
    fill(x-37,y,9,d-12,color(0xffffff,0.42),6)
    NSGraphicsContext.restoreGraphicsState()
    white.setStroke()
    path.lineWidth = 5
    path.stroke()
    let rim = NSBezierPath(ovalIn:rect(x-r-1,y-11,2*r+2,22))
    color(0x2c4468).setFill()
    rim.fill()
    rim.lineWidth=5
    rim.stroke()
}
func draw(_ a:Panel,_ idx:Int) {
    NSGradient(starting:ink,ending:color(0x1a2744))!.draw(in:rect(0,0,w,h), angle:-45)
    fill(80,89,18,37,blue,5)
    text(article.series ?? "AI 副驾实践手记",116,78,38,white,"Semibold")
    text(String(format:"%02d / %02d",idx+1,article.cards.count),1000,85,31,sub,"mono",240,1)
    fill(80,162,920,2,line)
    text(a.label,80,224,41,sky,"Semibold")
    for (i,t) in a.title.enumerated() {
        text(t,73,301+CGFloat(i)*138,117,white,"Semibold")
    }
    text(a.aside,80,643,45,sub)
    switch a.art {
    case "audio":
        for n in 0...79 {
            let x = CGFloat(n)
            let wave = abs(sin(x*3.53) * sin(x*0.23)) * (n > 66 ? 151 : 13)
            let length = 10 + wave
            fill(80+x*11.5,867-length/2,6,length,n>66 ? sky : muted,3)
        }
        fill(837,759,4,220,blue,2)
        fill(826,749,26,26,blue,13)
        text("00:00",80,933,29,muted,"mono")
        text("01:00",810,960,29,sky,"mono",200,1)
        text("01:11",1000,960,29,sky,"mono",200,1)
        text(a.lines[0],77,989,89,white,"Semibold")
        text(a.lines[1],82,1125,33,sky)
    case "cups":
        for n in 0..<5 { cup(185+CGFloat(n)*176,842+CGFloat(2-n)*18,n) }
        fill(98,1093,884,5,line)
        fill(98,1093,772,5,blue)
        fill(854,1080,30,30,white,15)
        text(a.lines[0],98,1123,34,sky,"mono")
        text(a.lines[1],982,1115,33,muted,"Medium",450,1)
    case "rows","note":
        let small = a.art=="note"
        for (i,row) in a.lines.enumerated() {
            let p = row.components(separatedBy:"|")
            let y = (small ? 751.0 : 768.0) + CGFloat(i)*(small ? 90.0 : 141.0)
            fill(80,y-6,920,2,line)
            text(p[0],81,y+(small ? 7 : 22),small ? 41:47,sky,"Semibold",190)
            text(p[1],320,y+(small ? 7 : 20),small ? 41:50,white,"Medium",675)
        }
    default: fatalError("Unsupported art type")
    }
    text(a.foot,80,1220,39,white,"Semibold")
    fill(80,1314,920,2,line)
    for n in 0..<article.cards.count { fill(80+CGFloat(n)*56,1360,42,8,n==idx ? blue:line,4) }
    text(article.brand,1000,1337,34,sub,"Semibold",400,1)
}
for (i,card) in article.cards.enumerated() {
    let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:Int(w),pixelsHigh:Int(h),bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    let ctx = NSGraphicsContext(bitmapImageRep:bitmap)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = ctx
    draw(card,i)
    NSGraphicsContext.restoreGraphicsState()
    let data = bitmap.representation(using:.png,properties:[:])!
    try data.write(to:dir.appendingPathComponent(String(format:"%02d.png",i+1)),options:.atomic)
}
