#import <UIKit/UIKit.h>
#import <objc/message.h>

static NSString *const LambShareGroup = @"group.com.psyche2024.connect";
static NSString *const LambShareURL = @"shoppig-rn-scheme://shareToChat";

@interface ShareViewController : UIViewController
@property (nonatomic, assign) BOOL shareSaved;
@property (nonatomic, assign) BOOL viewAppeared;
@property (nonatomic, assign) BOOL didOpenHost;
@property (nonatomic, assign) BOOL didFinish;
@property (nonatomic, copy) void (^openCompletion)(BOOL);
@end

@implementation ShareViewController

- (void)viewDidLoad
{
  [super viewDidLoad];
  self.view.backgroundColor = UIColor.clearColor;
  self.view.opaque = NO;
  self.view.alpha = 0;
  [self handleShare];
}

- (void)viewDidAppear:(BOOL)animated
{
  [super viewDidAppear:animated];
  [self hideChrome];
  self.viewAppeared = YES;
  [self openHostIfReady];
}

- (void)hideChrome
{
  UIView *view = self.view;
  while (view) {
    view.backgroundColor = UIColor.clearColor;
    view.opaque = NO;
    view = view.superview;
  }
}

- (void)handleShare
{
  NSExtensionItem *item = self.extensionContext.inputItems.firstObject;
  NSArray<NSItemProvider *> *providers = item.attachments ?: @[];
  NSURL *dir = [self shareDirectory];
  if (!dir || providers.count == 0) {
    [self finish];
    return;
  }

  dispatch_group_t group = dispatch_group_create();
  NSMutableArray *saved = [NSMutableArray array];
  for (NSItemProvider *provider in providers) {
    NSString *type = [self typeForProvider:provider];
    if (!type) continue;
    dispatch_group_enter(group);
    [provider loadFileRepresentationForTypeIdentifier:type
                                    completionHandler:^(NSURL *url, NSError *error) {
                                      if (url) {
                                        NSDictionary *file = [self copyFile:url toDirectory:dir type:type];
                                        if (file) {
                                          @synchronized(saved) {
                                            [saved addObject:file];
                                          }
                                        }
                                      }
                                      dispatch_group_leave(group);
                                    }];
  }

  dispatch_group_notify(group, dispatch_get_main_queue(), ^{
    NSData *data = [NSJSONSerialization dataWithJSONObject:saved options:0 error:nil];
    NSURL *manifest = [dir URLByAppendingPathComponent:@"manifest.json"];
    [data writeToURL:manifest atomically:YES];
    self.shareSaved = YES;
    [self openHostIfReady];
  });
}

- (NSURL *)shareDirectory
{
  NSURL *container =
      [NSFileManager.defaultManager containerURLForSecurityApplicationGroupIdentifier:LambShareGroup];
  if (!container) return nil;
  NSURL *dir = [container URLByAppendingPathComponent:@"incoming-share" isDirectory:YES];
  [NSFileManager.defaultManager createDirectoryAtURL:dir
                         withIntermediateDirectories:YES
                                          attributes:nil
                                               error:nil];
  return dir;
}

- (NSString *)typeForProvider:(NSItemProvider *)provider
{
  if ([provider hasItemConformingToTypeIdentifier:@"public.image"]) return @"public.image";
  if ([provider hasItemConformingToTypeIdentifier:@"public.movie"]) return @"public.movie";
  if ([provider hasItemConformingToTypeIdentifier:@"public.data"]) return @"public.data";
  if ([provider hasItemConformingToTypeIdentifier:@"public.file-url"]) return @"public.file-url";
  return nil;
}

- (NSDictionary *)copyFile:(NSURL *)url toDirectory:(NSURL *)dir type:(NSString *)type
{
  NSString *name = url.lastPathComponent.length ? url.lastPathComponent : @"file";
  NSString *destName = [NSString stringWithFormat:@"%@-%@", NSUUID.UUID.UUIDString, name];
  NSURL *dest = [dir URLByAppendingPathComponent:destName];
  NSError *error = nil;
  if (![NSFileManager.defaultManager copyItemAtURL:url toURL:dest error:&error]) return nil;
  NSDictionary *attrs = [NSFileManager.defaultManager attributesOfItemAtPath:dest.path error:nil];
  return @{
    @"uri" : dest.path ?: @"",
    @"name" : name,
    @"mime" : [self mimeForType:type name:name],
    @"size" : attrs[NSFileSize] ?: @0,
  };
}

- (NSString *)mimeForType:(NSString *)type name:(NSString *)name
{
  NSString *ext = name.pathExtension.lowercaseString;
  if ([ext isEqualToString:@"png"]) return @"image/png";
  if ([ext isEqualToString:@"jpg"] || [ext isEqualToString:@"jpeg"]) return @"image/jpeg";
  if ([ext isEqualToString:@"gif"]) return @"image/gif";
  if ([ext isEqualToString:@"heic"] || [ext isEqualToString:@"heif"]) return @"image/heic";
  if ([ext isEqualToString:@"webp"]) return @"image/webp";
  if ([ext isEqualToString:@"mp4"]) return @"video/mp4";
  if ([ext isEqualToString:@"mov"]) return @"video/quicktime";
  if ([ext isEqualToString:@"pdf"]) return @"application/pdf";
  if ([type isEqualToString:@"public.image"]) return @"image/jpeg";
  if ([type isEqualToString:@"public.movie"]) return @"video/mp4";
  return @"application/octet-stream";
}

- (void)openHostIfReady
{
  if (!self.shareSaved || !self.viewAppeared || self.didOpenHost) return;
  self.didOpenHost = YES;
  NSURL *url = [NSURL URLWithString:LambShareURL];
  if (![self openURL:url]) {
    [self finish];
    return;
  }
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.5 * NSEC_PER_SEC)),
                 dispatch_get_main_queue(), ^{
                   [self finish];
                 });
}

- (BOOL)openURL:(NSURL *)url
{
  SEL selector = sel_registerName("openURL:options:completionHandler:");
  Class applicationClass = NSClassFromString(@"UIApplication");
  UIResponder *responder = self;
  while ((responder = responder.nextResponder)) {
    if (!applicationClass || ![responder isKindOfClass:applicationClass]) continue;
    __weak typeof(self) weakSelf = self;
    self.openCompletion = ^(BOOL success) {
      dispatch_async(dispatch_get_main_queue(), ^{
        [weakSelf finish];
      });
    };
    void (*open)(id, SEL, NSURL *, NSDictionary *, void (^)(BOOL)) =
        (void (*)(id, SEL, NSURL *, NSDictionary *, void (^)(BOOL)))objc_msgSend;
    open(responder, selector, url, @{}, self.openCompletion);
    return YES;
  }
  return NO;
}

- (void)finish
{
  if (self.didFinish) return;
  self.didFinish = YES;
  [self.extensionContext completeRequestReturningItems:nil completionHandler:nil];
}

@end
