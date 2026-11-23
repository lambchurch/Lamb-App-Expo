#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

static NSString *const LambIncomingShareGroup = @"group.com.psyche2024.connect";
static NSString *const LambIncomingShareEvent = @"incomingShare";

@interface IncomingShareModule : RCTEventEmitter <RCTBridgeModule>
@end

@implementation IncomingShareModule

RCT_EXPORT_MODULE(IncomingShare);

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (NSArray<NSString *> *)supportedEvents
{
  return @[ LambIncomingShareEvent ];
}

- (void)startObserving
{
}

- (void)stopObserving
{
}

RCT_EXPORT_METHOD(consume:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  NSURL *container =
      [NSFileManager.defaultManager containerURLForSecurityApplicationGroupIdentifier:LambIncomingShareGroup];
  if (!container) {
    resolve(@[]);
    return;
  }
  NSURL *dir = [container URLByAppendingPathComponent:@"incoming-share"];
  NSURL *manifest = [dir URLByAppendingPathComponent:@"manifest.json"];
  NSData *data = [NSData dataWithContentsOfURL:manifest];
  if (!data) {
    resolve(@[]);
    return;
  }
  id parsed = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
  [NSFileManager.defaultManager removeItemAtURL:manifest error:nil];
  resolve([parsed isKindOfClass:[NSArray class]] ? parsed : @[]);
}

@end
