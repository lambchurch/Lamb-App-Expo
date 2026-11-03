#import <UIKit/UIKit.h>
#import <objc/runtime.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

static NSString *const LambChatImagePasteNotification = @"LambChatImagePaste";
static NSString *const LambChatComposerID = @"chat-composer";

static BOOL LambIsChatComposer(UIView *view)
{
  UIView *current = view;
  while (current) {
    if ([current.accessibilityIdentifier isEqualToString:LambChatComposerID]) {
      return YES;
    }
    if ([current respondsToSelector:NSSelectorFromString(@"nativeID")]) {
      NSString *nativeID = [current valueForKey:@"nativeID"];
      if ([nativeID isEqualToString:LambChatComposerID]) {
        return YES;
      }
    }
    current = current.superview;
  }
  return NO;
}

static BOOL LambTypeIsImage(NSString *type)
{
  return [type isEqualToString:@"public.png"] || [type isEqualToString:@"public.jpeg"] ||
      [type isEqualToString:@"public.jpg"] || [type isEqualToString:@"public.tiff"] ||
      [type isEqualToString:@"public.heic"] || [type isEqualToString:@"public.heif"] ||
      [type isEqualToString:@"com.compuserve.gif"] || [type isEqualToString:@"com.apple.uikit.image"] ||
      [type hasPrefix:@"public.image"];
}

static BOOL LambNameIsImage(NSString *name)
{
  NSString *lower = name.lowercaseString;
  return [lower hasSuffix:@".png"] || [lower hasSuffix:@".jpg"] || [lower hasSuffix:@".jpeg"] ||
      [lower hasSuffix:@".gif"] || [lower hasSuffix:@".heic"] || [lower hasSuffix:@".heif"] ||
      [lower hasSuffix:@".tiff"] || [lower hasSuffix:@".tif"] || [lower hasSuffix:@".webp"] ||
      [lower hasSuffix:@".bmp"];
}

static BOOL LambDataLooksLikeImage(NSData *data)
{
  if (data.length < 4) {
    return NO;
  }
  const unsigned char *bytes = data.bytes;
  if (bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47) {
    return YES;
  }
  if (bytes[0] == 0xFF && bytes[1] == 0xD8) {
    return YES;
  }
  if (bytes[0] == 0x47 && bytes[1] == 0x49 && bytes[2] == 0x46) {
    return YES;
  }
  if ((bytes[0] == 'I' && bytes[1] == 'I') || (bytes[0] == 'M' && bytes[1] == 'M')) {
    return YES;
  }
  return NO;
}

static UIImage *LambImageFromItemData(NSData *data)
{
  if (![data isKindOfClass:[NSData class]] || data.length == 0) {
    return nil;
  }
  return [UIImage imageWithData:data];
}

static UIImage *LambImageFromFileURL(id value)
{
  NSURL *url = nil;
  if ([value isKindOfClass:[NSURL class]]) {
    url = value;
  } else if ([value isKindOfClass:[NSString class]]) {
    url = [NSURL URLWithString:value];
  } else if ([value isKindOfClass:[NSData class]]) {
    NSString *string = [[NSString alloc] initWithData:value encoding:NSUTF8StringEncoding];
    url = [NSURL URLWithString:string];
  }
  if (!url.isFileURL || !LambNameIsImage(url.lastPathComponent)) {
    return nil;
  }
  return LambImageFromItemData([NSData dataWithContentsOfURL:url]);
}

static UIImage *LambImageFromPasteboardItems(void)
{
  UIPasteboard *board = UIPasteboard.generalPasteboard;
  (void)board.changeCount;
  for (NSDictionary *item in [board.items reverseObjectEnumerator]) {
    for (NSString *type in item) {
      id value = item[type];
      if ((LambTypeIsImage(type) || [type containsString:@"PNG"] || [type containsString:@"TIFF"]) &&
          [value isKindOfClass:[NSData class]]) {
        UIImage *image = LambImageFromItemData(value);
        if (image) {
          return image;
        }
      }
    }
    for (id value in item.allValues) {
      if ([value isKindOfClass:[NSData class]] && LambDataLooksLikeImage(value)) {
        UIImage *image = LambImageFromItemData(value);
        if (image) {
          return image;
        }
      }
      UIImage *fromFile = LambImageFromFileURL(value);
      if (fromFile) {
        return fromFile;
      }
    }
  }
  if (board.items.count > 0) {
    return nil;
  }
  return board.image;
}

static NSDictionary *LambImagePayload(UIImage *image)
{
  if (!image) {
    return nil;
  }
  NSData *jpeg = UIImageJPEGRepresentation(image, 0.85);
  if (jpeg.length == 0) {
    return nil;
  }
  return @{
    @"data" : [NSString stringWithFormat:@"data:image/jpeg;base64,%@",
                                         [jpeg base64EncodedStringWithOptions:0]],
    @"width" : @(image.size.width * image.scale),
    @"height" : @(image.size.height * image.scale),
  };
}

static void LambResolveImage(UIImage *image, RCTPromiseResolveBlock resolve)
{
  resolve(LambImagePayload(image));
}

static void LambReadPasteboardImage(void (^done)(UIImage *image))
{
  UIPasteboard *board = UIPasteboard.generalPasteboard;
  (void)board.changeCount;
  NSItemProvider *provider = board.itemProviders.lastObject;
  if (provider != nil && [provider canLoadObjectOfClass:[UIImage class]]) {
    [provider loadObjectOfClass:[UIImage class]
              completionHandler:^(__kindof id<NSItemProviderReading> _Nullable object, NSError *_Nullable error) {
                UIImage *image = [object isKindOfClass:[UIImage class]] ? (UIImage *)object : nil;
                if (!image) {
                  image = LambImageFromPasteboardItems() ?: board.image;
                }
                dispatch_async(dispatch_get_main_queue(), ^{
                  done(image);
                });
              }];
    return;
  }
  done(LambImageFromPasteboardItems() ?: board.image);
}

typedef BOOL (*LambCanPerformIMP)(id, SEL, SEL, id);
typedef void (*LambPasteIMP)(id, SEL, id);

static LambCanPerformIMP LambTextViewCanPerformIMP = NULL;
static LambCanPerformIMP LambTextFieldCanPerformIMP = NULL;
static LambPasteIMP LambTextViewPasteIMP = NULL;
static LambPasteIMP LambTextFieldPasteIMP = NULL;

static void LambDeliverImage(UIImage *image)
{
  NSDictionary *payload = LambImagePayload(image);
  if (!payload) {
    return;
  }
  [[NSNotificationCenter defaultCenter] postNotificationName:LambChatImagePasteNotification object:payload];
}

static BOOL LambCanPerform(id self, SEL _cmd, SEL action, id sender, LambCanPerformIMP original)
{
  if (original && original(self, _cmd, action, sender)) {
    return YES;
  }
  return action == @selector(paste:) && LambIsChatComposer(self);
}

static BOOL LambTextViewCanPerform(id self, SEL _cmd, SEL action, id sender)
{
  return LambCanPerform(self, _cmd, action, sender, LambTextViewCanPerformIMP);
}

static BOOL LambTextFieldCanPerform(id self, SEL _cmd, SEL action, id sender)
{
  return LambCanPerform(self, _cmd, action, sender, LambTextFieldCanPerformIMP);
}

static void LambPaste(id self, SEL _cmd, id sender, LambPasteIMP original)
{
  if (LambIsChatComposer(self)) {
    UIImage *image = LambImageFromPasteboardItems();
    if (!image) {
      image = UIPasteboard.generalPasteboard.image;
    }
    if (image) {
      LambDeliverImage(image);
      return;
    }
  }
  if (original) {
    original(self, _cmd, sender);
  }
}

static void LambTextViewPaste(id self, SEL _cmd, id sender)
{
  LambPaste(self, _cmd, sender, LambTextViewPasteIMP);
}

static void LambTextFieldPaste(id self, SEL _cmd, id sender)
{
  LambPaste(self, _cmd, sender, LambTextFieldPasteIMP);
}

static void LambSwizzle(Class cls, SEL selector, IMP replacement, IMP *original)
{
  if (!cls || !original || *original) {
    return;
  }
  Method method = class_getInstanceMethod(cls, selector);
  if (!method) {
    return;
  }
  *original = method_getImplementation(method);
  method_setImplementation(method, replacement);
}

static void LambInstallPasteMenu(void)
{
  Class textView = NSClassFromString(@"RCTUITextView");
  Class textField = NSClassFromString(@"RCTUITextField");
  LambSwizzle(textView, @selector(canPerformAction:withSender:), (IMP)LambTextViewCanPerform, (IMP *)&LambTextViewCanPerformIMP);
  LambSwizzle(textField, @selector(canPerformAction:withSender:), (IMP)LambTextFieldCanPerform, (IMP *)&LambTextFieldCanPerformIMP);
  LambSwizzle(textView, @selector(paste:), (IMP)LambTextViewPaste, (IMP *)&LambTextViewPasteIMP);
  LambSwizzle(textField, @selector(paste:), (IMP)LambTextFieldPaste, (IMP *)&LambTextFieldPasteIMP);
}

@interface ChatImagePasteMenu : RCTEventEmitter
@end

@implementation ChatImagePasteMenu

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

- (instancetype)init
{
  if (self = [super init]) {
    [[NSNotificationCenter defaultCenter] addObserver:self
                                             selector:@selector(onPaste:)
                                                 name:LambChatImagePasteNotification
                                               object:nil];
    LambInstallPasteMenu();
  }
  return self;
}

- (void)dealloc
{
  [[NSNotificationCenter defaultCenter] removeObserver:self];
}

- (NSArray<NSString *> *)supportedEvents
{
  return @[ @"chatImagePaste" ];
}

- (void)onPaste:(NSNotification *)note
{
  id body = [note.object isKindOfClass:[NSDictionary class]] ? note.object : [NSNull null];
  [self sendEventWithName:@"chatImagePaste" body:body];
}

RCT_EXPORT_METHOD(readImage : (RCTPromiseResolveBlock)resolve rejecter : (RCTPromiseRejectBlock)reject)
{
  LambReadPasteboardImage(^(UIImage *image) {
    LambResolveImage(image, resolve);
  });
}

@end
