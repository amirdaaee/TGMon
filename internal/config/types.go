package config

type HttpConfigType struct {
	UserName     string   `env:"USER_NAME,required"`
	UserPass     string   `env:"USER_PASS,required"`
	ApiToken     string   `env:"API_TOKEN,required"`
	Swagger      bool     `env:"SWAGGER" envDefault:"false"`
	CoresAllowed []string `env:"CORES_ALLOWED_ORIGINS"`
	ListenAddr   string   `env:"LISTEN_ADDR" envDefault:":8080"`
}
type TelegramConfigType struct {
	AppID               int      `env:"APP_ID,required"`
	AppHash             string   `env:"APP_HASH,required"`
	TGSocksProxy        string   `env:"TG_SOCKS_PROXY"`
	BotToken            string   `env:"BOT_TOKEN,required"`
	WorkerTokens        []string `env:"WORKER_TOKENS,notEmpty"`
	SessionDir          string   `env:"SESSION_DIR" envDefault:"sessions"`
	ChannelID           int64    `env:"CHANNEL_ID,required"`
	RateLimitRPS        int      `env:"RATE_LIMIT_RPS" envDefault:"30"`
	RateLimitBurst      int      `env:"RATE_LIMIT_BURST" envDefault:"10"`
	FloodWaitMaxRetries int      `env:"FLOOD_WAIT_MAX_RETRIES" envDefault:"10"`
	FloodWaitMaxWaitSec int      `env:"FLOOD_WAIT_MAX_WAIT_SEC" envDefault:"60"`
}
type MinioConfigType struct {
	Endpoint  string `env:"ENDPOINT,required"`
	AccessKey string `env:"ACCESS_KEY,required"`
	SecretKey string `env:"SECRET_KEY,required"`
	Bucket    string `env:"BUCKET,required"`
	Secure    bool   `env:"SECURE" envDefault:"true"`
}
type MongoDBConfigType struct {
	Uri    string `env:"URI,required"`
	DBName string `env:"DB_NAME,required"`
}
type FuseConfigType struct {
	Enabled    bool   `env:"ENABLED" envDefault:"true"`
	AllowOther bool   `env:"ALLOW_OTHER" envDefault:"true"`
	Debug      bool   `env:"DEBUG" envDefault:"false"`
	MediaDir   string `env:"MEDIA_DIR" envDefault:"/tgmon-data/media"`
}
type RuntimeConfigType struct {
	LogLevel     string `env:"LOG_LEVEL" envDefault:"warning"`
	Dev          bool   `env:"DEV" envDefault:"false"`
	KeepDupFiles bool   `env:"KEEP_DUP_FILE"`
}
type StreamConfigType struct {
	StreamBufferCount int `env:"BUFFER_COUNT" envDefault:"16"`
	StreamConcurrency int `env:"CONCURRENCY" envDefault:"2"`
	StreamMaxRetries  int `env:"MAX_RETRIES" envDefault:"3"`
	StreamTimeoutSec  int `env:"TIMEOUT_SEC" envDefault:"30"`
}
type ConfigType struct {
	TelegramConfig TelegramConfigType `envPrefix:"TELEGRAM__"`
	HttpConfig     HttpConfigType     `envPrefix:"HTTP__"`
	MinioConfig    MinioConfigType    `envPrefix:"MINIO__"`
	MongoDBConfig  MongoDBConfigType  `envPrefix:"MONGODB__"`
	FuseConfig     FuseConfigType     `envPrefix:"FUSE__"`
	RuntimeConfig  RuntimeConfigType  `envPrefix:"RUNTIME__"`
	StreamConfig   StreamConfigType   `envPrefix:"STREAM__"`
}
